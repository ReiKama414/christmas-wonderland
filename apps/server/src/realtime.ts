import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import { applyOp, canEditDoc, toPublicMessage, type DocOp, type MessageRow, type Role, type WorkMeta } from '@cw/shared';
import { clientIp, isAdmin, roleFor, sha256 } from './auth';
import { findUnsafeUrl, windowLimiter } from './security';
import type { Ctx } from './app';
import { effectiveMessage, loadWork, type WorkRow } from './routes/works';

interface Peer {
  id: string;
  ws: WebSocket;
  role: Role;
  name: string;
  color: string;
  senderTokenHash: string | null;
  ip: string;
}

const MAX_PEERS_PER_ROOM = 100;
const MAX_SOCKETS_PER_IP = 50; // generous: schools and families share one IP
const MAX_TRANSIENT_BYTES = 64 * 1024;

export interface Realtime {
  broadcastDoc(workId: string, doc: unknown, revision: number, except: string | null): void;
  broadcastMeta(workId: string, meta: WorkMeta): void;
  broadcastMessage(workId: string, row: MessageRow, workUnlockAt: Date | string | null, ownerOnly?: boolean): void;
  broadcastRemoval(workId: string, messageId: string): void;
  roomSize(workId: string): number;
  /** Disconnect everyone in a work (deleted / taken down). */
  closeRoom(workId: string): void;
  /** Disconnect peers holding `role` (e.g. after the edit link is rotated). */
  dropRole(workId: string, role: Role): void;
}

const COLORS = ['#C8102E', '#1E6B47', '#2B5DAA', '#D4A72C', '#6E4AA8', '#E77FA6', '#2A9D8F', '#E8833A'];

export function createRealtime(app: FastifyInstance, ctx: Ctx): Realtime {
  const rooms = new Map<string, Map<string, Peer>>();
  const perIp = new Map<string, number>();
  let seq = 0;

  const send = (p: Peer, msg: unknown) => {
    if (p.ws.readyState === 1) p.ws.send(JSON.stringify(msg));
  };
  const each = (workId: string, fn: (p: Peer) => void) => rooms.get(workId)?.forEach(fn);
  const peerList = (workId: string) => [...(rooms.get(workId)?.values() ?? [])].map((p) => ({ id: p.id, name: p.name, color: p.color, role: p.role }));

  app.get('/ws', { websocket: true }, async (socket, req) => {
    const ip = clientIp(req);
    const admin = isAdmin(req, ctx.cfg);
    if (!admin && (perIp.get(ip) ?? 0) >= MAX_SOCKETS_PER_IP) {
      socket.close(4429, 'too many connections');
      return;
    }
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      const n = (perIp.get(ip) ?? 1) - 1;
      if (n <= 0) perIp.delete(ip);
      else perIp.set(ip, n);
    };
    socket.on('close', release);
    const q = req.query as Record<string, string | undefined>;
    const workId = q.work ?? '';
    let row: WorkRow;
    try {
      row = await loadWork(ctx, workId);
    } catch {
      socket.close(4404, 'not found');
      return;
    }
    const role = roleFor(row, { workToken: q.token, editKey: q.edit });
    if (row.visibility === 'private' && !canEditDoc(role)) {
      socket.close(4403, 'forbidden');
      return;
    }
    if ((rooms.get(workId)?.size ?? 0) >= MAX_PEERS_PER_ROOM && !canEditDoc(role)) {
      socket.close(4429, 'room full');
      return;
    }
    const peer: Peer = {
      id: 'p' + ++seq,
      ws: socket,
      role,
      name: (q.name ?? '').slice(0, 30) || 'Guest',
      color: COLORS[seq % COLORS.length],
      senderTokenHash: q.client ? sha256(q.client) : null,
      ip,
    };
    // presence/cursor updates arrive at pointer rate; ops are slower. Abusers get disconnected.
    const allowMsg = windowLimiter(admin ? 10_000 : 120, 1000);
    let strikes = 0;
    if (!rooms.has(workId)) rooms.set(workId, new Map());
    rooms.get(workId)!.set(peer.id, peer);
    send(peer, { t: 'hello', you: peer.id, role, revision: row.revision, color: peer.color });
    each(workId, (p) => send(p, { t: 'peers', peers: peerList(workId) }));

    socket.on('message', async (raw) => {
      if (!allowMsg()) {
        if (++strikes > 50) socket.close(4429, 'rate limited');
        return;
      }
      const text = String(raw);
      let msg: any;
      try {
        msg = JSON.parse(text);
      } catch {
        return;
      }
      if (msg?.t === 'presence') {
        const cursor = msg.cursor && typeof msg.cursor === 'object' ? { x: Number(msg.cursor.x) || 0, y: Number(msg.cursor.y) || 0, z: Number(msg.cursor.z) || 0 } : null;
        if (typeof msg.name === 'string') peer.name = msg.name.slice(0, 30);
        each(workId, (p) => p !== peer && send(p, { t: 'presence', id: peer.id, name: peer.name, color: peer.color, cursor, selection: Array.isArray(msg.selection) ? msg.selection.slice(0, 50).filter((x: unknown) => typeof x === 'string').map((x: string) => x.slice(0, 64)) : [] }));
        return;
      }
      if (msg?.t === 'op') {
        if (!canEditDoc(peer.role)) return send(peer, { t: 'error', code: 'FORBIDDEN', clientSeq: msg.clientSeq });
        const op = msg.op as DocOp;
        if (!op || typeof op !== 'object' || findUnsafeUrl(op)) return send(peer, { t: 'reject', clientSeq: msg.clientSeq });
        if (msg.transient) {
          if (text.length > MAX_TRANSIENT_BYTES) return;
          // live drag preview: relay only, not persisted
          each(workId, (p) => p !== peer && send(p, { t: 'op', op, from: peer.id, transient: true }));
          return;
        }
        try {
          const result = await ctx.mutex(workId, async () => {
            const cur = await loadWork(ctx, workId);
            const next = applyOp(cur.doc, op);
            if (!next) return null;
            const json = JSON.stringify(next);
            if (json.length > 4 * 1024 * 1024) return null;
            const { rows } = await ctx.db.query<{ revision: number }>('UPDATE works SET doc = $2::jsonb, revision = revision + 1, updated_at = now() WHERE id = $1 RETURNING revision', [workId, json]);
            return rows[0].revision;
          });
          if (result == null) return send(peer, { t: 'reject', clientSeq: msg.clientSeq });
          send(peer, { t: 'ack', clientSeq: msg.clientSeq, revision: result });
          each(workId, (p) => p !== peer && send(p, { t: 'op', op, from: peer.id, revision: result }));
        } catch (e) {
          app.log.error(e);
          send(peer, { t: 'reject', clientSeq: msg.clientSeq });
        }
      }
    });
    socket.on('close', () => {
      rooms.get(workId)?.delete(peer.id);
      if (rooms.get(workId)?.size === 0) rooms.delete(workId);
      else each(workId, (p) => send(p, { t: 'peers', peers: peerList(workId) }));
    });
  });

  return {
    broadcastDoc(workId, doc, revision, except) {
      each(workId, (p) => p.id !== except && send(p, { t: 'doc', doc, revision }));
    },
    broadcastMeta(workId, meta) {
      each(workId, (p) => {
        // a work turned private stops streaming to viewers at once
        if (meta.visibility === 'private' && !canEditDoc(p.role)) p.ws.close(4403, 'forbidden');
        else send(p, { t: 'meta', meta });
      });
    },
    broadcastMessage(workId, row, workUnlockAt, ownerOnly = false) {
      // Each peer receives its own filtered view: locked secret bodies never leave the server.
      const now = ctx.now();
      const eff = effectiveMessage(row, workUnlockAt);
      each(workId, (p) => {
        const pub = toPublicMessage(eff, { role: p.role, now, senderTokenHash: p.senderTokenHash, ownerOnly });
        if (pub) send(p, { t: 'message', message: pub });
        else send(p, { t: 'message-removed', id: row.id });
      });
    },
    broadcastRemoval(workId, id) {
      each(workId, (p) => send(p, { t: 'message-removed', id }));
    },
    roomSize: (workId) => rooms.get(workId)?.size ?? 0,
    closeRoom(workId) {
      each(workId, (p) => p.ws.close(4404, 'gone'));
    },
    dropRole(workId, role) {
      each(workId, (p) => p.role === role && p.ws.close(4403, 'access revoked'));
    },
  };
}
