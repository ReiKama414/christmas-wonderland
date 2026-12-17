import type { DocOp, PublicMessage, Role, WorkMeta } from '@cw/shared';
import { useSettings } from '../store/settings';

export interface Peer {
  id: string;
  name: string;
  color: string;
  role: Role;
}
export interface RealtimeHandlers {
  onOp?: (op: DocOp, from: string, transient: boolean) => void;
  onDoc?: (doc: any, revision: number) => void;
  onMeta?: (meta: WorkMeta) => void;
  onMessage?: (m: PublicMessage) => void;
  onMessageRemoved?: (id: string) => void;
  onPeers?: (peers: Peer[]) => void;
  onPresence?: (p: { id: string; name: string; color: string; cursor: { x: number; y: number; z: number } | null; selection: string[] }) => void;
  onStatus?: (s: 'connecting' | 'open' | 'closed') => void;
  onHello?: (h: { you: string; role: Role }) => void;
  onReject?: () => void;
}

/** WebSocket client with auto-reconnect. Ops are optimistic locally and authoritative on the server. */
export class RealtimeClient {
  private ws: WebSocket | null = null;
  private seq = 0;
  private closed = false;
  private retry = 0;
  you = '';
  constructor(
    private workId: string,
    private creds: { workToken?: string | null; editKey?: string | null },
    private h: RealtimeHandlers,
  ) {
    this.connect();
  }
  private connect() {
    const s = useSettings.getState();
    const q = new URLSearchParams({ work: this.workId, client: s.clientToken, name: s.displayName || 'Guest' });
    if (this.creds.workToken) q.set('token', this.creds.workToken);
    if (this.creds.editKey) q.set('edit', this.creds.editKey);
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.h.onStatus?.('connecting');
    const ws = new WebSocket(`${proto}://${location.host}/ws?${q}`);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.h.onStatus?.('open');
    };
    ws.onmessage = (ev) => {
      let m: any;
      try {
        m = JSON.parse(ev.data);
      } catch {
        return;
      }
      switch (m.t) {
        case 'hello':
          this.you = m.you;
          this.h.onHello?.(m);
          break;
        case 'op':
          this.h.onOp?.(m.op, m.from, !!m.transient);
          break;
        case 'doc':
          this.h.onDoc?.(m.doc, m.revision);
          break;
        case 'meta':
          this.h.onMeta?.(m.meta);
          break;
        case 'message':
          this.h.onMessage?.(m.message);
          break;
        case 'message-removed':
          this.h.onMessageRemoved?.(m.id);
          break;
        case 'peers':
          this.h.onPeers?.(m.peers);
          break;
        case 'presence':
          this.h.onPresence?.(m);
          break;
        case 'reject':
          this.h.onReject?.();
          break;
      }
    };
    ws.onclose = () => {
      this.h.onStatus?.('closed');
      if (this.closed) return;
      const delay = Math.min(10000, 500 * 2 ** this.retry++);
      setTimeout(() => !this.closed && this.connect(), delay);
    };
  }
  send(op: DocOp, transient = false) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'op', op, transient, clientSeq: ++this.seq }));
  }
  presence(cursor: { x: number; y: number; z?: number } | null, selection: string[] = []) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'presence', cursor, selection, name: useSettings.getState().displayName || 'Guest' }));
  }
  close() {
    this.closed = true;
    this.ws?.close();
  }
}
