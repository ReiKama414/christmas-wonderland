import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { defaultDoc2D, defaultDoc3D } from '@cw/shared';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { openDb } from '../src/db';
import { openStorage } from '../src/storage';

let clock = new Date('2026-12-10T12:00:00Z');
const cfg = loadConfig({ dataDir: mkdtempSync(join(tmpdir(), 'cw-test-')), adminToken: 'admin-secret', adminIps: [], webDist: '/nonexistent' });
let app: Awaited<ReturnType<typeof buildApp>>['app'];
const ADMIN = { 'x-admin-token': 'admin-secret' };

beforeAll(async () => {
  const db = await openDb('', null);
  const storage = await openStorage(cfg);
  ({ app } = await buildApp({ cfg, db, storage, now: () => clock }));
});
afterAll(() => app.close());

async function createWork(headers: Record<string, string> = ADMIN, body: Record<string, unknown> = {}, remoteAddress = '127.0.0.1') {
  const r = await app.inject({ method: 'POST', url: '/api/works', headers, remoteAddress, payload: { kind: '2d', title: 'My tree', doc: defaultDoc2D(), ...body } });
  return { status: r.statusCode, json: r.json() };
}

describe('works', () => {
  it('creates, reads and updates a work with owner token', async () => {
    const { status, json } = await createWork();
    expect(status).toBe(201);
    const id = json.meta.id;
    const guest = await app.inject({ method: 'GET', url: `/api/works/${id}` });
    expect(guest.json().role).toBe('decorator');
    const upd = await app.inject({ method: 'PUT', url: `/api/works/${id}`, headers: { 'x-work-token': json.ownerToken }, payload: { title: 'Renamed' } });
    expect(upd.json().meta.title).toBe('Renamed');
    const forbidden = await app.inject({ method: 'PUT', url: `/api/works/${id}`, payload: { title: 'Hack' } });
    expect(forbidden.statusCode).toBe(403);
    const editor = await app.inject({ method: 'PUT', url: `/api/works/${id}`, headers: { 'x-edit-key': json.editKey }, payload: { doc: { ...defaultDoc2D(), themeId: 'pixel' } } });
    expect(editor.statusCode).toBe(200);
    const editorMeta = await app.inject({ method: 'PUT', url: `/api/works/${id}`, headers: { 'x-edit-key': json.editKey }, payload: { visibility: 'public' } });
    expect(editorMeta.statusCode).toBe(403);
  });

  it('hides private works from everyone except owner/editor', async () => {
    const { json } = await createWork(ADMIN, { visibility: 'private' });
    expect((await app.inject({ method: 'GET', url: `/api/works/${json.meta.id}` })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/api/works/${json.meta.id}`, headers: { 'x-work-token': json.ownerToken } })).json().role).toBe('owner');
  });

  it('lists only public works in the gallery', async () => {
    const { json } = await createWork(ADMIN, { visibility: 'public', kind: '3d', doc: defaultDoc3D() });
    const list = (await app.inject({ method: 'GET', url: '/api/works?kind=3d' })).json().works;
    expect(list.map((w: any) => w.id)).toContain(json.meta.id);
    expect(list.every((w: any) => w.visibility === 'public')).toBe(true);
  });
});

describe('IP quota', () => {
  it('allows one work per IP, admin bypasses', async () => {
    const a = await createWork({}, {}, '10.0.0.5');
    expect(a.status).toBe(201);
    const b = await createWork({}, {}, '10.0.0.5');
    expect(b.status).toBe(429);
    expect(b.json.error).toBe('IP_QUOTA_WORK');
    const c = await createWork(ADMIN, {}, '10.0.0.5');
    expect(c.status).toBe(201);
    expect((await createWork({}, {}, '10.0.0.6')).status).toBe(201);
    const q = (await app.inject({ method: 'GET', url: '/api/quota', remoteAddress: '10.0.0.5' })).json();
    expect(q.canCreate).toBe(false);
  });

  it('allows one wish per IP per tree; owner exempt', async () => {
    const { json } = await createWork();
    const id = json.meta.id;
    const post = (headers: Record<string, string> = {}) => app.inject({ method: 'POST', url: `/api/works/${id}/messages`, headers, payload: { body: 'hi', authorName: 'A' } });
    expect((await post()).statusCode).toBe(201);
    const second = await post();
    expect(second.statusCode).toBe(429);
    expect(second.json().error).toBe('IP_QUOTA_MESSAGE');
    expect((await post({ 'x-work-token': json.ownerToken })).statusCode).toBe(201);
    expect((await post({ 'x-work-token': json.ownerToken })).statusCode).toBe(201);
    expect((await post(ADMIN)).statusCode).toBe(201);
  });
});

describe('secret wishes', () => {
  it('never sends a locked body to anyone, including the owner', async () => {
    clock = new Date('2026-12-10T12:00:00Z');
    const { json } = await createWork(ADMIN, { unlockAt: '2026-12-25T00:00:00.000Z' });
    const id = json.meta.id;
    const r = await app.inject({ method: 'POST', url: `/api/works/${id}/messages`, headers: { ...ADMIN, 'x-client-token': 'guest-1' }, payload: { body: 'TOP-SECRET-WISH', authorName: 'Mina' } });
    expect(r.statusCode).toBe(201);
    // sender sees their own message
    expect(r.json().message.body).toBe('TOP-SECRET-WISH');
    const asOwner = await app.inject({ method: 'GET', url: `/api/works/${id}/messages`, headers: { 'x-work-token': json.ownerToken } });
    expect(asOwner.body).not.toContain('TOP-SECRET-WISH');
    expect(asOwner.json().messages[0].locked).toBe(true);
    const asGuest = await app.inject({ method: 'GET', url: `/api/works/${id}/messages` });
    expect(asGuest.body).not.toContain('TOP-SECRET-WISH');
    clock = new Date('2026-12-25T00:00:01Z');
    const after = await app.inject({ method: 'GET', url: `/api/works/${id}/messages`, headers: { 'x-work-token': json.ownerToken } });
    expect(after.json().messages[0].body).toBe('TOP-SECRET-WISH');
    expect(after.json().messages[0].locked).toBe(false);
    clock = new Date('2026-12-10T12:00:00Z');
  });

  it('keeps wish-tree letters private to the owner even after Christmas', async () => {
    clock = new Date('2026-12-10T12:00:00Z');
    const doc = { ...defaultDoc2D(), letters: { nickname: 'Rei', tree: 'fir', sky: 'night', topper: 'star' } };
    const { json } = await createWork(ADMIN, { doc, unlockAt: '2026-12-25T00:00:00.000Z' });
    const id = json.meta.id;
    await app.inject({ method: 'POST', url: `/api/works/${id}/messages`, headers: { ...ADMIN, 'x-client-token': 'friend-a' }, payload: { body: 'LETTER-FOR-REI', authorName: 'Ami', placement: { assetId: 'charm-cocoa' } } });
    clock = new Date('2026-12-25T08:00:00Z');
    const guest = await app.inject({ method: 'GET', url: `/api/works/${id}/messages`, headers: { 'x-client-token': 'stranger' } });
    expect(guest.body).not.toContain('LETTER-FOR-REI');
    expect(guest.json().messages[0].private).toBe(true);
    expect(guest.json().messages[0].authorName).toBe('Ami');
    const sender = await app.inject({ method: 'GET', url: `/api/works/${id}/messages`, headers: { 'x-client-token': 'friend-a' } });
    expect(sender.json().messages[0].body).toBe('LETTER-FOR-REI');
    const owner = await app.inject({ method: 'GET', url: `/api/works/${id}/messages`, headers: { 'x-work-token': json.ownerToken } });
    expect(owner.json().messages[0].body).toBe('LETTER-FOR-REI');
    clock = new Date('2026-12-10T12:00:00Z');
  });

  it('respects per-message unlock time and moderation', async () => {
    const { json } = await createWork(ADMIN, { requireApproval: true });
    const id = json.meta.id;
    await app.inject({ method: 'POST', url: `/api/works/${id}/messages`, headers: ADMIN, payload: { body: 'capsule', isSecret: true, unlockAt: '2027-12-25T00:00:00.000Z' } });
    const guest = (await app.inject({ method: 'GET', url: `/api/works/${id}/messages` })).json();
    expect(guest.messages).toHaveLength(0); // pending, hidden from guests
    const owner = (await app.inject({ method: 'GET', url: `/api/works/${id}/messages`, headers: { 'x-work-token': json.ownerToken } })).json();
    expect(owner.messages[0].status).toBe('pending');
    expect(owner.messages[0].body).toBeUndefined();
    const mid = owner.messages[0].id;
    await app.inject({ method: 'PATCH', url: `/api/works/${id}/messages/${mid}`, headers: { 'x-work-token': json.ownerToken }, payload: { status: 'approved' } });
    const guest2 = (await app.inject({ method: 'GET', url: `/api/works/${id}/messages` })).json();
    expect(guest2.messages).toHaveLength(1);
    expect(guest2.messages[0].locked).toBe(true);
    const del = await app.inject({ method: 'DELETE', url: `/api/works/${id}/messages/${mid}`, headers: { 'x-work-token': json.ownerToken } });
    expect(del.statusCode).toBe(200);
  });

  it('rejects wishes when decorating is closed', async () => {
    const { json } = await createWork(ADMIN, { allowDecorate: false });
    const r = await app.inject({ method: 'POST', url: `/api/works/${json.meta.id}/messages`, payload: { body: 'x' } });
    expect(r.statusCode).toBe(403);
  });
});

describe('advent', () => {
  it('only returns content for opened doors', async () => {
    clock = new Date('2026-12-05T04:00:00Z'); // Dec 5 12:00 UTC+8
    const doors = (await app.inject({ method: 'GET', url: '/api/advent?tz=480' })).json().doors;
    expect(doors[4].open).toBe(true);
    expect(doors[4].zh).toBeTruthy();
    expect(doors[5].open).toBe(false);
    expect(doors[5].zh).toBeUndefined();
    clock = new Date('2026-12-10T12:00:00Z');
  });
});

describe('realtime', () => {
  it('syncs ops between two editors and filters secret broadcasts', async () => {
    const { json } = await createWork(ADMIN, { kind: '3d', doc: defaultDoc3D(), unlockAt: '2026-12-25T00:00:00.000Z' });
    const id = json.meta.id;
    await app.listen({ port: 0 });
    const port = (app.server.address() as any).port;
    const open = (qs: string) =>
      new Promise<{ ws: WebSocket; msgs: any[] }>((res) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?work=${id}&${qs}`);
        const msgs: any[] = [];
        ws.on('message', (m) => msgs.push(JSON.parse(String(m))));
        ws.on('open', () => res({ ws, msgs }));
      });
    const a = await open(`token=${json.ownerToken}`);
    const b = await open(`edit=${json.editKey}`);
    const guest = await open('');
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    await wait(150);
    a.ws.send(JSON.stringify({ t: 'op', clientSeq: 1, op: { k: 'orn.add', ornament: { id: 'o1', designId: 'x', u: 0.5, theta: 1, depth: 0, scale: 1, tilt: 0, spin: 0 } } }));
    guest.ws.send(JSON.stringify({ t: 'op', clientSeq: 1, op: { k: 'orn.remove', id: 'o1' } }));
    await wait(300);
    expect(b.msgs.some((m) => m.t === 'op' && m.op.k === 'orn.add')).toBe(true);
    expect(guest.msgs.some((m) => m.t === 'error' && m.code === 'FORBIDDEN')).toBe(true);
    const doc = (await app.inject({ method: 'GET', url: `/api/works/${id}` })).json().doc;
    expect(doc.ornaments).toHaveLength(1);
    await app.inject({ method: 'POST', url: `/api/works/${id}/messages`, headers: ADMIN, payload: { body: 'WS-SECRET', placement: { u: 0.4, theta: 2 } } });
    await wait(200);
    const all = JSON.stringify([...a.msgs, ...b.msgs, ...guest.msgs]);
    expect(all).not.toContain('WS-SECRET');
    expect(guest.msgs.some((m) => m.t === 'message' && m.message.locked)).toBe(true);
    [a, b, guest].forEach((c) => c.ws.close());
  });
});

describe('security', () => {
  it('rejects remote and script URLs in documents and ornament designs, but not in free text', async () => {
    const doc = defaultDoc3D();
    const bad = { ...doc, designs: { x: { id: 'x', image: 'https://tracker.example/p.png' } } };
    const r = await createWork(ADMIN, { kind: '3d', doc: bad });
    expect(r.status).toBe(400);
    expect(r.json.error).toBe('UNSAFE_URL');
    const js = await createWork(ADMIN, { kind: '3d', doc: { ...doc, designs: { x: { id: 'x', image: 'javascript:alert(1)' } } } });
    expect(js.status).toBe(400);
    const html = await createWork(ADMIN, { kind: '3d', doc: { ...doc, designs: { x: { id: 'x', image: 'data:text/html,<script>1</script>' } } } });
    expect(html.status).toBe(400);
    const ok = await createWork(ADMIN, { kind: '3d', title: 'see https://example.com', doc: { ...doc, designs: { x: { id: 'x', image: 'data:image/png;base64,AAAA', text: 'https://fine.example' } } } });
    expect(ok.status).toBe(201);

    const { json } = await createWork(ADMIN);
    const wish = await app.inject({
      method: 'POST',
      url: `/api/works/${json.meta.id}/messages`,
      remoteAddress: '10.9.9.1',
      payload: { body: 'hi', isSecret: false, placement: { u: 0.5, theta: 1, design: { id: 'g', image: '//evil.example/x.png' } } },
    });
    expect(wish.statusCode).toBe(400);
  });

  it('ignores spoofed X-Forwarded-For unless a proxy is trusted', async () => {
    const { json } = await createWork(ADMIN);
    const post = (xff: string) =>
      app.inject({ method: 'POST', url: `/api/works/${json.meta.id}/messages`, remoteAddress: '10.20.30.40', headers: { 'x-forwarded-for': xff }, payload: { body: 'hello', isSecret: false } });
    expect((await post('1.1.1.1')).statusCode).toBe(201);
    // a different forged address is still the same client
    expect((await post('2.2.2.2')).statusCode).toBe(429);
  });

  it('does not reveal the caller IP to non-admins', async () => {
    const r = (await app.inject({ method: 'GET', url: '/api/admin/check', remoteAddress: '10.1.2.3' })).json();
    expect(r).toEqual({ admin: false });
    expect((await app.inject({ method: 'GET', url: '/api/admin/check', headers: ADMIN })).json().admin).toBe(true);
  });

  it('erases wishes and personal data when a work is deleted, and supports operator takedown', async () => {
    const { json } = await createWork(ADMIN, { title: 'Secret title', ownerName: 'Rei' });
    const id = json.meta.id;
    await app.inject({ method: 'POST', url: `/api/works/${id}/messages`, remoteAddress: '10.5.5.5', payload: { authorName: 'Mina', body: 'private words', isSecret: false } });
    expect((await app.inject({ method: 'DELETE', url: `/api/works/${id}`, headers: { 'x-work-token': json.ownerToken } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: `/api/works/${id}` })).statusCode).toBe(404);
    const wishes = await app.inject({ method: 'GET', url: `/api/works/${id}/messages`, headers: { 'x-work-token': json.ownerToken } });
    expect(wishes.statusCode).toBe(404);
    const again = await createWork(ADMIN);
    const takedownGuest = await app.inject({ method: 'DELETE', url: `/api/admin/works/${again.json.meta.id}` });
    expect(takedownGuest.statusCode).toBe(404);
    const takedown = await app.inject({ method: 'DELETE', url: `/api/admin/works/${again.json.meta.id}`, headers: ADMIN });
    expect(takedown.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: `/api/works/${again.json.meta.id}` })).statusCode).toBe(404);
  });

  it('rate-limits wish posting per client', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) {
      const { json } = await createWork(ADMIN);
      const r = await app.inject({ method: 'POST', url: `/api/works/${json.meta.id}/messages`, remoteAddress: '10.77.0.1', payload: { body: 'spam ' + i, isSecret: false } });
      codes.push(r.statusCode);
    }
    expect(codes.slice(0, 10).every((c) => c === 201)).toBe(true);
    expect(codes.at(-1)).toBe(429);
  });

  it('rejects uploads whose bytes do not match the declared image type', async () => {
    const boundary = '----cw';
    const payload = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="x.png"\r\nContent-Type: image/png\r\n\r\n<html><script>alert(1)</script>\r\n--${boundary}--\r\n`;
    const r = await app.inject({ method: 'POST', url: '/api/uploads', headers: { 'content-type': `multipart/form-data; boundary=${boundary}` }, payload });
    expect(r.statusCode).toBe(415);
  });

  it('sends hardening headers', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/time' });
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['referrer-policy']).toBe('same-origin');
    expect(r.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('quota on a shared IP', () => {
  it("the owner's own wish does not block a guest on the same IP", async () => {
    const { json } = await createWork(ADMIN);
    const id = json.meta.id;
    const own = await app.inject({ method: 'POST', url: `/api/works/${id}/messages`, remoteAddress: '10.66.0.1', headers: { 'x-work-token': json.ownerToken }, payload: { body: 'from the owner', isSecret: false } });
    expect(own.statusCode).toBe(201);
    const guest = await app.inject({ method: 'POST', url: `/api/works/${id}/messages`, remoteAddress: '10.66.0.1', payload: { body: 'from a housemate', isSecret: false } });
    expect(guest.statusCode).toBe(201);
    const again = await app.inject({ method: 'POST', url: `/api/works/${id}/messages`, remoteAddress: '10.66.0.1', payload: { body: 'second', isSecret: false } });
    expect(again.statusCode).toBe(429);
  });
});

describe('trust proxy', () => {
  it('TRUST_PROXY=true believes exactly one proxy hop', async () => {
    const { parseTrustProxy } = await import('../src/security');
    const c2 = loadConfig({ dataDir: mkdtempSync(join(tmpdir(), 'cw-tp-')), adminToken: '', adminIps: ['203.0.113.9'], webDist: '/nonexistent', trustProxy: parseTrustProxy('true') });
    const db2 = await openDb('', null);
    const { app: a2 } = await buildApp({ cfg: c2, db: db2, storage: await openStorage(c2) });
    const check = (xff: string) => a2.inject({ method: 'GET', url: '/api/admin/check', remoteAddress: '10.0.0.2', headers: { 'x-forwarded-for': xff } }).then((r) => r.json().admin);
    // the proxy appended the real client last; a forged left-most entry is ignored
    expect(await check('203.0.113.9, 198.51.100.7')).toBe(false);
    expect(await check('198.51.100.7, 203.0.113.9')).toBe(true);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('10.0.0.0/8, 127.0.0.1')).toEqual(['10.0.0.0/8', '127.0.0.1']);
    await a2.close();
  });
});
