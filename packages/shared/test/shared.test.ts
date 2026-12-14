import { describe, expect, it } from 'vitest';
import { applyOp, assetSvg, colorBucket, defaultDoc2D, defaultDoc3D, getCatalog, isUnlocked, nextChristmas, searchAssets, THEMES_2D, toPublicMessage } from '../src';

describe('asset catalog', () => {
  const cat = getCatalog();
  it('has at least 300 unique assets', () => {
    expect(cat.length).toBeGreaterThanOrEqual(300);
    expect(new Set(cat.map((a) => a.id)).size).toBe(cat.length);
  });
  it('renders every asset to a non-trivial, well-formed SVG', () => {
    for (const a of cat) {
      const s = assetSvg(a.id)!;
      expect(s.startsWith('<svg'), a.id).toBe(true);
      expect(s.endsWith('</svg>'), a.id).toBe(true);
      expect(s.replace(/data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+/g, ''), a.id).not.toMatch(/NaN|undefined|Infinity/);
      expect(s.length, a.id).toBeGreaterThan(200);
      expect((s.match(/<(path|rect|circle|ellipse|polygon|polyline|line|text|g|image)\b/g) ?? []).length, a.id).toBeGreaterThanOrEqual(1);
      // photo assets embed their pixels; nothing may point at another host
      for (const m of s.matchAll(/href="([^"]*)"/g)) expect(m[1].startsWith('data:image/') || m[1].startsWith('#'), a.id).toBe(true);
    }
  });
  it('gives every 2D theme its own sticker set', () => {
    expect(THEMES_2D).toHaveLength(12);
    for (const t of THEMES_2D) expect(cat.filter((a) => a.theme === t.id).length, t.id).toBeGreaterThanOrEqual(8);
  });
  it('searches by text (zh/en), category and color', () => {
    expect(searchAssets({ text: '貓' }).length).toBeGreaterThan(10);
    expect(searchAssets({ text: 'bauble', color: 'red' }).length).toBeGreaterThan(3);
    expect(searchAssets({ category: 'snowflake' }).length).toBeGreaterThanOrEqual(12);
    expect(colorBucket('#C8102E')).toBe('red');
    expect(colorBucket('#ffffff')).toBe('white');
  });
});

describe('permissions', () => {
  const row = { id: 'm', work_id: 'w', author_name: 'A', body: 'secret', is_secret: true, unlock_at: '2026-12-25T00:00:00Z', status: 'approved' as const, placement: null, created_at: '2026-12-01T00:00:00Z', sender_token_hash: 'h' };
  it('strips locked bodies', () => {
    const before = toPublicMessage(row, { role: 'owner', now: new Date('2026-12-24T23:59:59Z') })!;
    expect(before.body).toBeUndefined();
    expect(before.locked).toBe(true);
    const after = toPublicMessage(row, { role: 'viewer', now: new Date('2026-12-25T00:00:00Z') })!;
    expect(after.body).toBe('secret');
  });
  it('lets the sender read their own sealed wish', () => {
    expect(toPublicMessage(row, { role: 'viewer', now: new Date('2026-12-01T00:00:00Z'), senderTokenHash: 'h' })!.body).toBe('secret');
  });
  it('computes next Christmas in UTC+8', () => {
    expect(nextChristmas(new Date('2026-12-10T00:00:00Z')).toISOString()).toBe('2026-12-24T16:00:00.000Z');
    expect(nextChristmas(new Date('2026-12-26T00:00:00Z')).toISOString()).toBe('2027-12-24T16:00:00.000Z');
    expect(isUnlocked(null, new Date())).toBe(true);
  });
});

describe('ops', () => {
  it('applies 3D ornament ops', () => {
    let d = defaultDoc3D();
    d = applyOp(d, { k: 'orn.add', ornament: { id: 'a', designId: 'x', u: 0.5, theta: 0, depth: 0, scale: 1, tilt: 0, spin: 0 } })!;
    d = applyOp(d, { k: 'orn.update', id: 'a', patch: { scale: 2 } })!;
    expect(d.ornaments[0].scale).toBe(2);
    expect(applyOp(d, { k: 'patch', key: 'evil', value: 1 })).toBeNull();
    d = applyOp(d, { k: 'orn.remove', id: 'a' })!;
    expect(d.ornaments).toHaveLength(0);
  });
  it('applies 2D node ops', () => {
    let d = defaultDoc2D();
    const n = { id: 'n1', type: 'sticker' as const, assetId: 'bow-red', name: 'bow', x: 1, y: 2, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, locked: false, hidden: false, width: 100, height: 100 };
    d = applyOp(d, { k: 'node.upsert', node: n })!;
    d = applyOp(d, { k: 'node.upsert', node: { ...n, id: 'n2' } })!;
    d = applyOp(d, { k: 'nodes.order', ids: ['n2', 'n1'] })!;
    expect(d.nodes.map((x) => x.id)).toEqual(['n2', 'n1']);
  });
});
