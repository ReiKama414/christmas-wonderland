import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  canEditDoc,
  canModerate,
  canPostMessage,
  canView,
  toPublicMessage,
  isOwnerOnlyDoc,
  uid,
  type MessageRow,
  type Role,
  type WorkMeta,
} from '@cw/shared';
import { clientIp, isAdmin, newSecret, requestTokens, roleFor, sha256 } from '../auth';
import type { Ctx } from '../app';
import { findUnsafeUrl } from '../security';

const limit = (max: number) => ({ config: { rateLimit: { max, timeWindow: '1 minute' } } });

export interface WorkRow {
  id: string;
  kind: '2d' | '3d';
  title: string;
  owner_name: string;
  owner_token_hash: string;
  edit_key_hash: string | null;
  visibility: 'public' | 'unlisted' | 'private';
  allow_decorate: boolean;
  require_approval: boolean;
  unlock_at: Date | string | null;
  year: number;
  doc: any;
  thumbnail_key: string | null;
  revision: number;
  creator_ip: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  deleted_at: Date | string | null;
}

const iso = (d: Date | string | null) => (d == null ? null : new Date(d).toISOString());
const MAX_DOC_BYTES = 4 * 1024 * 1024;

export function toMeta(r: WorkRow): WorkMeta {
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    ownerName: r.owner_name,
    visibility: r.visibility,
    allowDecorate: r.allow_decorate,
    requireApproval: r.require_approval,
    unlockAt: iso(r.unlock_at),
    year: r.year,
    thumbnailUrl: r.thumbnail_key ? `/uploads/${r.thumbnail_key}` : null,
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
    revision: r.revision,
  };
}

const metaFields = {
  title: z.string().max(120).optional(),
  ownerName: z.string().max(60).optional(),
  visibility: z.enum(['public', 'unlisted', 'private']).optional(),
  allowDecorate: z.boolean().optional(),
  requireApproval: z.boolean().optional(),
  unlockAt: z.string().datetime().nullable().optional(),
};

const createSchema = z.object({ kind: z.enum(['2d', '3d']), doc: z.record(z.string(), z.any()), ...metaFields });
const updateSchema = z.object({ doc: z.record(z.string(), z.any()).optional(), baseRevision: z.number().int().optional(), ...metaFields });
const messageSchema = z.object({
  authorName: z.string().trim().max(40).nullable().optional(),
  body: z.string().trim().min(1).max(2000),
  isSecret: z.boolean().default(false),
  unlockAt: z.string().datetime().nullable().optional(),
  placement: z
    .object({
      x: z.number().optional(),
      y: z.number().optional(),
      u: z.number().min(0).max(1).optional(),
      theta: z.number().optional(),
      assetId: z.string().max(80).nullable().optional(),
      designId: z.string().max(80).nullable().optional(),
      design: z.record(z.string(), z.any()).nullable().optional(),
      scale: z.number().min(0.1).max(5).optional(),
    })
    .nullable()
    .optional(),
});

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    msg?: string,
  ) {
    super(msg ?? code);
  }
}

export async function loadWork(ctx: Ctx, id: string): Promise<WorkRow> {
  const { rows } = await ctx.db.query<WorkRow>('SELECT * FROM works WHERE id = $1 AND deleted_at IS NULL', [id]);
  if (!rows[0]) throw new HttpError(404, 'NOT_FOUND');
  return rows[0];
}

export async function authorize(ctx: Ctx, req: FastifyRequest, id: string): Promise<{ row: WorkRow; role: Role }> {
  const row = await loadWork(ctx, id);
  const role = roleFor(row, requestTokens(req));
  // private works are invisible (404, not 403) to anyone but owner/editor
  if (!canView(row.visibility, role)) throw new HttpError(404, 'NOT_FOUND');
  return { row, role };
}

function rejectBigDoc(doc: unknown) {
  if (Buffer.byteLength(JSON.stringify(doc)) > MAX_DOC_BYTES) throw new HttpError(413, 'DOC_TOO_LARGE', 'Upload images first; the document may not exceed 4 MB.');
  // images must be uploads or inline data: a remote URL would leak every viewer's IP to a third party
  const bad = findUnsafeUrl(doc);
  if (bad) throw new HttpError(400, 'UNSAFE_URL', `External or script URLs are not allowed (${bad.slice(0, 80)}).`);
}

/** The work-level unlock date (e.g. Christmas morning) seals every wish; a wish may carry its own later date. */
export function effectiveMessage(m: MessageRow, workUnlockAt: Date | string | null): MessageRow {
  if (!workUnlockAt) return m;
  const w = new Date(workUnlockAt).getTime();
  const own = m.unlock_at ? new Date(m.unlock_at).getTime() : 0;
  return { ...m, is_secret: true, unlock_at: new Date(Math.max(w, own)).toISOString() };
}

export async function listMessages(ctx: Ctx, row: WorkRow, role: Role, clientToken?: string) {
  const { rows } = await ctx.db.query<MessageRow>('SELECT * FROM messages WHERE work_id = $1 ORDER BY created_at ASC', [row.id]);
  const now = ctx.now();
  const senderTokenHash = clientToken ? sha256(clientToken) : null;
  const ownerOnly = isOwnerOnlyDoc(row.doc);
  return rows.map((m) => toPublicMessage(effectiveMessage(m, row.unlock_at), { role, now, senderTokenHash, ownerOnly })).filter(Boolean);
}

/**
 * Deleting a work erases what it holds about people: wishes (with sender IPs and names), the document,
 * the owner name and the creator IP. Only an id tombstone remains so old links answer 404.
 */
export async function purgeWork(ctx: Ctx, id: string): Promise<number> {
  await ctx.db.query('DELETE FROM messages WHERE work_id = $1', [id]);
  const { rows } = await ctx.db.query(
    `UPDATE works SET deleted_at = COALESCE(deleted_at, now()), doc = '{}'::jsonb, title = '', owner_name = '', creator_ip = NULL, thumbnail_key = NULL, edit_key_hash = NULL
     WHERE id = $1 RETURNING id`,
    [id],
  );
  return rows.length;
}

export function registerWorkRoutes(app: FastifyInstance, ctx: Ctx) {
  const send = (reply: FastifyReply, e: unknown) => {
    if (e instanceof HttpError) return reply.code(e.status).send({ error: e.code, message: e.message });
    if (e instanceof z.ZodError) return reply.code(400).send({ error: 'INVALID', issues: e.issues });
    throw e;
  };

  app.get('/api/time', async () => ({ now: ctx.now().toISOString() }));

  const adminHits = new Map<string, number[]>();
  const checkAdminRate = (bucket: string, max: number, windowMs = 60_000): number => {
    const now = Date.now();
    const arr = (adminHits.get(bucket) ?? []).filter((ts) => now - ts < windowMs);
    if (arr.length >= max) {
      adminHits.set(bucket, arr);
      return Math.max(1, Math.ceil((arr[0] + windowMs - now) / 1000));
    }
    arr.push(now);
    adminHits.set(bucket, arr);
    return 0;
  };

  app.get('/api/admin/check', limit(15), async (req) => {
    const admin = isAdmin(req, ctx.cfg);
    // the caller's IP is only echoed to the operator (useful for filling ADMIN_IPS)
    return admin ? { admin, ip: clientIp(req) } : { admin };
  });

  // Operator works directory (rate-limited for free-tier protection): lists all non-deleted works without leaking IPs, tokens, or full docs.
  app.get('/api/admin/works', async (req, reply) => {
    if (!isAdmin(req, ctx.cfg)) return reply.code(404).send({ error: 'NOT_FOUND' });
    const retryAfter = checkAdminRate('list', 30);
    if (retryAfter > 0) {
      reply.header('Retry-After', String(retryAfter));
      return reply.code(429).send({ error: 'RATE_LIMITED', message: `Too many requests, retry in ${retryAfter}s`, retryAfter });
    }
    const q = req.query as { q?: string; kind?: string; visibility?: string; limit?: string; offset?: string };
    const take = Math.max(1, Math.min(50, Number(q.limit ?? 24) || 24));
    const offset = Math.max(0, Number(q.offset ?? 0) || 0);
    const where: string[] = ['w.deleted_at IS NULL'];
    const params: unknown[] = [];
    if (q.kind === '2d' || q.kind === '3d') {
      params.push(q.kind);
      where.push(`w.kind = $${params.length}`);
    }
    if (q.visibility === 'public' || q.visibility === 'unlisted' || q.visibility === 'private') {
      params.push(q.visibility);
      where.push(`w.visibility = $${params.length}`);
    }
    const search = (q.q ?? '').trim();
    if (search) {
      params.push(`%${search.slice(0, 80)}%`);
      const p = `$${params.length}`;
      where.push(`(w.title ILIKE ${p} OR w.owner_name ILIKE ${p} OR w.id ILIKE ${p})`);
    }
    const whereSql = where.join(' AND ');
    const countRes = await ctx.db.query<{ total: number }>(`SELECT count(*)::int AS total FROM works w WHERE ${whereSql}`, params);
    const listParams = [...params, take, offset];
    const { rows } = await ctx.db.query<{
      id: string;
      kind: '2d' | '3d';
      title: string;
      owner_name: string;
      visibility: 'public' | 'unlisted' | 'private';
      allow_decorate: boolean;
      require_approval: boolean;
      unlock_at: Date | string | null;
      year: number;
      thumbnail_key: string | null;
      revision: number;
      created_at: Date | string;
      updated_at: Date | string;
      is_wish_tree: boolean;
      message_count: number;
    }>(
      `SELECT
         w.id, w.kind, w.title, w.owner_name, w.visibility,
         w.allow_decorate, w.require_approval, w.unlock_at, w.year,
         w.thumbnail_key, w.revision, w.created_at, w.updated_at,
         (w.doc->'letters' IS NOT NULL) AS is_wish_tree,
         (SELECT count(*)::int FROM messages m WHERE m.work_id = w.id) AS message_count
       FROM works w
       WHERE ${whereSql}
       ORDER BY w.updated_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams,
    );
    const statsRes = await ctx.db.query<{
      total: number;
      pub: number;
      unlisted: number;
      priv: number;
      rooms: number;
      wish_trees: number;
      editors_2d: number;
    }>(
      `SELECT
         count(*)::int AS total,
         count(*) FILTER (WHERE visibility = 'public')::int AS pub,
         count(*) FILTER (WHERE visibility = 'unlisted')::int AS unlisted,
         count(*) FILTER (WHERE visibility = 'private')::int AS priv,
         count(*) FILTER (WHERE kind = '3d')::int AS rooms,
         count(*) FILTER (WHERE kind = '2d' AND doc->'letters' IS NOT NULL)::int AS wish_trees,
         count(*) FILTER (WHERE kind = '2d' AND doc->'letters' IS NULL)::int AS editors_2d
       FROM works
       WHERE deleted_at IS NULL`,
    );
    const st = statsRes.rows[0] ?? { total: 0, pub: 0, unlisted: 0, priv: 0, rooms: 0, wish_trees: 0, editors_2d: 0 };
    return {
      items: rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        isWishTree: Boolean(r.is_wish_tree),
        sharePath: r.is_wish_tree ? `/t/${r.id}` : `/w/${r.id}`,
        title: r.title,
        ownerName: r.owner_name,
        visibility: r.visibility,
        allowDecorate: r.allow_decorate,
        requireApproval: r.require_approval,
        unlockAt: iso(r.unlock_at),
        year: r.year,
        thumbnailUrl: r.thumbnail_key ? `/uploads/${r.thumbnail_key}` : null,
        messageCount: Number(r.message_count ?? 0),
        createdAt: iso(r.created_at)!,
        updatedAt: iso(r.updated_at)!,
      })),
      total: Number(countRes.rows[0]?.total ?? 0),
      limit: take,
      offset,
      stats: {
        total: Number(st.total),
        public: Number(st.pub),
        unlisted: Number(st.unlisted),
        private: Number(st.priv),
        rooms: Number(st.rooms),
        wishTrees: Number(st.wish_trees),
        editors2d: Number(st.editors_2d),
      },
    };
  });

  // Operator takedown (abuse reports): removes a work and all of its wishes and personal data.
  app.delete('/api/admin/works/:id', limit(30), async (req, reply) => {
    if (!isAdmin(req, ctx.cfg)) return reply.code(404).send({ error: 'NOT_FOUND' });
    const retryAfter = checkAdminRate('delete', 15);
    if (retryAfter > 0) {
      reply.header('Retry-After', String(retryAfter));
      return reply.code(429).send({ error: 'RATE_LIMITED', message: `Too many requests, retry in ${retryAfter}s`, retryAfter });
    }
    const { id } = req.params as { id: string };
    const n = await purgeWork(ctx, id);
    if (!n) return reply.code(404).send({ error: 'NOT_FOUND' });
    ctx.realtime.closeRoom(id);
    return { ok: true };
  });

  app.get('/api/quota', async (req) => {
    const ip = clientIp(req);
    const admin = isAdmin(req, ctx.cfg);
    const { rows } = await ctx.db.query<{ n: string }>('SELECT count(*)::text AS n FROM works WHERE creator_ip = $1 AND deleted_at IS NULL', [ip]);
    const used = Number(rows[0].n);
    return { admin, worksUsed: used, worksLimit: admin ? null : 1, canCreate: admin || used < 1 };
  });

  // --------------------------------------------------------------- works
  app.post('/api/works', limit(10), async (req, reply) => {
    try {
      const body = createSchema.parse(req.body);
      rejectBigDoc(body.doc);
      const ip = clientIp(req);
      if (!isAdmin(req, ctx.cfg)) {
        const { rows } = await ctx.db.query<{ n: string }>('SELECT count(*)::text AS n FROM works WHERE creator_ip = $1 AND deleted_at IS NULL', [ip]);
        if (Number(rows[0].n) >= 1) throw new HttpError(429, 'IP_QUOTA_WORK', 'You have already published a work.');
      }
      const id = uid('');
      const ownerToken = newSecret();
      const editKey = newSecret();
      const now = ctx.now();
      const { rows } = await ctx.db.query<WorkRow>(
        `INSERT INTO works (id, kind, title, owner_name, owner_token_hash, edit_key_hash, visibility, allow_decorate, require_approval, unlock_at, year, doc, creator_ip, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$14) RETURNING *`,
        [
          id,
          body.kind,
          body.title ?? '',
          body.ownerName ?? '',
          sha256(ownerToken),
          sha256(editKey),
          body.visibility ?? 'unlisted',
          body.allowDecorate ?? true,
          body.requireApproval ?? false,
          body.unlockAt ?? null,
          now.getUTCFullYear(),
          JSON.stringify(body.doc),
          ip,
          now.toISOString(),
        ],
      );
      return reply.code(201).send({ meta: toMeta(rows[0]), ownerToken, editKey });
    } catch (e) {
      return send(reply, e);
    }
  });

  app.get('/api/works', async (req) => {
    const q = req.query as { kind?: string; limit?: string; year?: string };
    const limit = Math.min(60, Number(q.limit ?? 30) || 30);
    const params: unknown[] = [limit];
    let where = "visibility = 'public' AND deleted_at IS NULL";
    if (q.kind === '2d' || q.kind === '3d') {
      params.push(q.kind);
      where += ` AND kind = $${params.length}`;
    }
    if (q.year && /^\d{4}$/.test(q.year)) {
      params.push(Number(q.year));
      where += ` AND year = $${params.length}`;
    }
    const { rows } = await ctx.db.query<WorkRow>(`SELECT * FROM works WHERE ${where} ORDER BY created_at DESC LIMIT $1`, params);
    return { works: rows.map(toMeta) };
  });

  app.get('/api/works/:id', async (req, reply) => {
    try {
      const { id } = req.params as { id: string };
      const { row, role } = await authorize(ctx, req, id);
      return { meta: toMeta(row), doc: row.doc, role };
    } catch (e) {
      return send(reply, e);
    }
  });

  app.put('/api/works/:id', limit(240), async (req, reply) => {
    try {
      const { id } = req.params as { id: string };
      const { row, role } = await authorize(ctx, req, id);
      if (!canEditDoc(role)) throw new HttpError(403, 'FORBIDDEN');
      const body = updateSchema.parse(req.body);
      const touchesMeta = ['title', 'visibility', 'allowDecorate', 'requireApproval', 'unlockAt', 'ownerName'].some((k) => (body as any)[k] !== undefined);
      if (touchesMeta && role !== 'owner') throw new HttpError(403, 'OWNER_ONLY');
      if (body.doc) rejectBigDoc(body.doc);
      if (body.baseRevision != null && body.baseRevision !== row.revision) throw new HttpError(409, 'REVISION_CONFLICT');
      const updated = await ctx.mutex(id, async () => {
        const { rows } = await ctx.db.query<WorkRow>(
          `UPDATE works SET
             doc = COALESCE($2::jsonb, doc),
             title = COALESCE($3, title),
             owner_name = COALESCE($4, owner_name),
             visibility = COALESCE($5, visibility),
             allow_decorate = COALESCE($6, allow_decorate),
             require_approval = COALESCE($7, require_approval),
             unlock_at = CASE WHEN $8::boolean THEN $9::timestamptz ELSE unlock_at END,
             revision = revision + 1,
             updated_at = now()
           WHERE id = $1 RETURNING *`,
          [
            id,
            body.doc ? JSON.stringify(body.doc) : null,
            body.title ?? null,
            body.ownerName ?? null,
            body.visibility ?? null,
            body.allowDecorate ?? null,
            body.requireApproval ?? null,
            body.unlockAt !== undefined,
            body.unlockAt ?? null,
          ],
        );
        return rows[0];
      });
      if (body.doc) ctx.realtime.broadcastDoc(id, updated.doc, updated.revision, null);
      ctx.realtime.broadcastMeta(id, toMeta(updated));
      return { meta: toMeta(updated) };
    } catch (e) {
      return send(reply, e);
    }
  });

  app.delete('/api/works/:id', async (req, reply) => {
    try {
      const { id } = req.params as { id: string };
      const { role } = await authorize(ctx, req, id);
      if (role !== 'owner') throw new HttpError(403, 'OWNER_ONLY');
      await purgeWork(ctx, id);
      ctx.realtime.closeRoom(id);
      return { ok: true };
    } catch (e) {
      return send(reply, e);
    }
  });

  app.post('/api/works/:id/edit-key', limit(20), async (req, reply) => {
    try {
      const { id } = req.params as { id: string };
      const { role } = await authorize(ctx, req, id);
      if (role !== 'owner') throw new HttpError(403, 'OWNER_ONLY');
      const editKey = newSecret();
      await ctx.db.query('UPDATE works SET edit_key_hash = $2 WHERE id = $1', [id, sha256(editKey)]);
      // co-editors holding the old link lose access immediately
      ctx.realtime.dropRole(id, 'editor');
      return { editKey };
    } catch (e) {
      return send(reply, e);
    }
  });

  app.post('/api/works/:id/thumbnail', { bodyLimit: 6 * 1024 * 1024, ...limit(20) }, async (req, reply) => {
    try {
      const { id } = req.params as { id: string };
      const { role } = await authorize(ctx, req, id);
      if (!canEditDoc(role)) throw new HttpError(403, 'FORBIDDEN');
      const { dataUrl } = z.object({ dataUrl: z.string().startsWith('data:image/') }).parse(req.body);
      const m = /^data:(image\/(png|jpeg|webp));base64,(.+)$/.exec(dataUrl);
      if (!m) throw new HttpError(400, 'BAD_IMAGE');
      const buf = Buffer.from(m[3], 'base64');
      const key = `thumbs/${id}-${Date.now()}.${m[2] === 'jpeg' ? 'jpg' : m[2]}`;
      await ctx.storage.put(key, buf, m[1]);
      await ctx.db.query('UPDATE works SET thumbnail_key = $2 WHERE id = $1', [id, key]);
      return { url: `/uploads/${key}` };
    } catch (e) {
      return send(reply, e);
    }
  });

  // ------------------------------------------------------------ messages
  app.get('/api/works/:id/messages', async (req, reply) => {
    try {
      const { id } = req.params as { id: string };
      const { row, role } = await authorize(ctx, req, id);
      const messages = await listMessages(ctx, row, role, requestTokens(req).clientToken);
      return { messages, now: ctx.now().toISOString() };
    } catch (e) {
      return send(reply, e);
    }
  });

  app.post('/api/works/:id/messages', limit(10), async (req, reply) => {
    try {
      const { id } = req.params as { id: string };
      const { row, role } = await authorize(ctx, req, id);
      if (!canPostMessage(role, { allowDecorate: row.allow_decorate })) throw new HttpError(403, 'DECORATING_CLOSED');
      const body = messageSchema.parse(req.body);
      const ip = clientIp(req);
      const tokens = requestTokens(req);
      const exempt = role === 'owner' || isAdmin(req, ctx.cfg);
      if (!exempt) {
        const { rows } = await ctx.db.query('SELECT 1 FROM messages WHERE work_id = $1 AND sender_ip = $2 LIMIT 1', [id, ip]);
        if (rows.length) throw new HttpError(429, 'IP_QUOTA_MESSAGE', 'You have already left a wish on this tree.');
      }
      const unlockAt = body.isSecret && body.unlockAt ? new Date(body.unlockAt) : null;
      const isSecret = body.isSecret;
      if (body.placement) rejectBigDoc(body.placement);
      const mid = uid('m_');
      const status = row.require_approval && role !== 'owner' ? 'pending' : 'approved';
      const { rows } = await ctx.db.query<MessageRow>(
        `INSERT INTO messages (id, work_id, author_name, body, is_secret, unlock_at, status, placement, sender_token_hash, sender_ip, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11) RETURNING *`,
        [
          mid,
          id,
          body.authorName || null,
          body.body,
          isSecret,
          unlockAt?.toISOString() ?? null,
          status,
          body.placement ? JSON.stringify(body.placement) : null,
          tokens.clientToken ? sha256(tokens.clientToken) : null,
          // exempt posters (owner / operator) are not counted, so their wishes must not use up a guest's slot on a shared IP
          exempt ? null : ip,
          ctx.now().toISOString(),
        ],
      );
      ctx.realtime.broadcastMessage(id, rows[0], row.unlock_at, isOwnerOnlyDoc(row.doc));
      const pub = toPublicMessage(effectiveMessage(rows[0], row.unlock_at), { role, now: ctx.now(), senderTokenHash: tokens.clientToken ? sha256(tokens.clientToken) : null, ownerOnly: isOwnerOnlyDoc(row.doc) });
      return reply.code(201).send({ message: pub });
    } catch (e) {
      return send(reply, e);
    }
  });

  app.patch('/api/works/:id/messages/:mid', limit(120), async (req, reply) => {
    try {
      const { id, mid } = req.params as { id: string; mid: string };
      const { row, role } = await authorize(ctx, req, id);
      if (!canModerate(role)) throw new HttpError(403, 'OWNER_ONLY');
      const { status } = z.object({ status: z.enum(['pending', 'approved', 'hidden']) }).parse(req.body);
      const { rows } = await ctx.db.query<MessageRow>('UPDATE messages SET status = $3 WHERE id = $2 AND work_id = $1 RETURNING *', [id, mid, status]);
      if (!rows[0]) throw new HttpError(404, 'NOT_FOUND');
      ctx.realtime.broadcastMessage(id, rows[0], row.unlock_at, isOwnerOnlyDoc(row.doc));
      return { ok: true };
    } catch (e) {
      return send(reply, e);
    }
  });

  app.delete('/api/works/:id/messages/:mid', limit(60), async (req, reply) => {
    try {
      const { id, mid } = req.params as { id: string; mid: string };
      const { role } = await authorize(ctx, req, id);
      const tokens = requestTokens(req);
      const { rows } = await ctx.db.query<MessageRow>('SELECT * FROM messages WHERE id = $2 AND work_id = $1', [id, mid]);
      const msg = rows[0];
      if (!msg) throw new HttpError(404, 'NOT_FOUND');
      const isSender = !!tokens.clientToken && msg.sender_token_hash === sha256(tokens.clientToken);
      if (!canModerate(role) && !isSender) throw new HttpError(403, 'FORBIDDEN');
      await ctx.db.query('DELETE FROM messages WHERE id = $1', [mid]);
      ctx.realtime.broadcastRemoval(id, mid);
      return { ok: true };
    } catch (e) {
      return send(reply, e);
    }
  });
}
