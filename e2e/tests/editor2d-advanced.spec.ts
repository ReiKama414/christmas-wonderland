import { expect, test, type Page } from '@playwright/test';
import { session } from './helpers';

type N = { id: string; type: string; name: string; x: number; y: number; scaleX: number; locked: boolean; hidden: boolean; children?: N[] };
type S = { doc: { width: number; height: number; themeId: string; nodes: N[] }; selection: string[] };
const state = (p: Page) => p.evaluate(() => (window as unknown as { __cwEditor2D: { getState(): S } }).__cwEditor2D.getState());

/** Screen-space box of a node as drawn by Konva, plus where the canvas' vertical centre line is on screen. */
const box = (p: Page, id: string) =>
  p.evaluate((id) => {
    const K = (window as any).Konva;
    const st = K.stages.find((s: any) => s.container().closest('[data-testid=canvas-2d]'));
    const n = st.findOne('#' + id);
    const r = n.getClientRect();
    const c = st.container().getBoundingClientRect();
    const tf = n.getLayer().getAbsoluteTransform();
    const doc = (window as any).__cwEditor2D.getState().doc;
    return {
      left: c.left + r.x,
      cx: c.left + r.x + r.width / 2,
      cy: c.top + r.y + r.height / 2,
      midX: c.left + tf.point({ x: doc.width / 2, y: 0 }).x,
      fit: tf.m[0] as number,
      visible: n.isVisible() as boolean,
      draggable: n.draggable() as boolean,
    };
  }, id);

async function addText(p: Page, text: string) {
  await p.getByTestId('left-text').click();
  await p.getByTestId('text-input').fill(text);
  await p.getByTestId('add-text').click();
  await expect.poll(async () => (await state(p)).doc.nodes.some((n) => n.name === text)).toBe(true);
  return (await state(p)).doc.nodes.find((n) => n.name === text)!.id;
}
const layer = (p: Page, name: string) => p.getByTestId('layer-item').filter({ hasText: name });

test('2D free editor: themes, group, align, snap, layer order, lock, hide, flip, copy/paste', async ({ browser, isMobile }) => {
  test.skip(!!isMobile, 'desktop layout');
  const ctx = await session(browser, { admin: true, viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto('/studio/2d');
  await expect(p.getByTestId('canvas-2d')).toBeVisible();
  await p.waitForFunction(() => !!(window as any).__cwEditor2D && !!(window as any).Konva);

  // themes: 12, each one switches the document's theme
  await p.getByTestId('left-theme').click();
  const THEMES = ['pink-sweet', 'washi', 'retro', 'dreamy', 'gothic', 'pixel', 'forest', 'cats', 'snowland', 'minimal', 'candy', 'starry'];
  for (const id of THEMES) await expect(p.getByTestId(`theme-${id}`)).toBeVisible();
  const before = (await state(p)).doc.themeId;
  const next = THEMES.find((id) => id !== before && id !== 'minimal')!;
  await p.getByTestId(`theme-${next}`).click();
  await expect.poll(async () => (await state(p)).doc.themeId).toBe(next);

  const a = await addText(p, '甲字');
  const b = await addText(p, '乙字');
  const n0 = (await state(p)).doc.nodes.length;
  await p.getByTestId('tab-layers').click();

  // group / ungroup
  await layer(p, '甲字').click();
  await layer(p, '乙字').click({ modifiers: ['Shift'] });
  await expect.poll(async () => (await state(p)).selection.length).toBe(2);
  await p.getByTestId('group').click();
  await expect.poll(async () => (await state(p)).doc.nodes.length).toBe(n0 - 1);
  const g = (await state(p)).doc.nodes.find((n) => n.type === 'group')!;
  expect(g.children!.map((c) => c.id).sort()).toEqual([a, b].sort());
  await p.getByTestId('ungroup').click();
  await expect.poll(async () => (await state(p)).doc.nodes.length).toBe(n0);
  expect((await state(p)).doc.nodes.some((n) => n.type === 'group')).toBe(false);

  // align left: both left edges line up on screen
  await layer(p, '甲字').click();
  await layer(p, '乙字').click({ modifiers: ['Shift'] });
  await p.getByTestId('align').selectOption('left');
  await expect.poll(async () => Math.abs((await box(p, a)).left - (await box(p, b)).left)).toBeLessThan(1);

  // snapping: drop a node 3 px right of the canvas centre line → it snaps onto it; with snapping off it stays off
  const dragNear = async (id: string) => {
    const s = await box(p, id);
    await p.mouse.move(s.cx, s.cy);
    await p.mouse.down();
    await p.mouse.move(s.cx + 20, s.cy + 60, { steps: 4 });
    await p.mouse.move(s.midX + 3, s.cy + 120, { steps: 6 });
    await p.mouse.up();
    const e = await box(p, id);
    return Math.abs(e.cx - e.midX) / e.fit; // distance in document units
  };
  await layer(p, '甲字').click();
  expect(await p.getByTestId('snap').getAttribute('aria-pressed')).toBe('true');
  expect(await dragNear(a)).toBeLessThan(0.75);
  await p.getByTestId('snap').click();
  await expect(p.getByTestId('snap')).toHaveAttribute('aria-pressed', 'false');
  expect(await dragNear(a)).toBeGreaterThan(1.5);
  await p.getByTestId('snap').click();

  // layer order
  const idx = async (id: string) => (await state(p)).doc.nodes.findIndex((n) => n.id === id);
  await layer(p, '甲字').click();
  const ia = await idx(a);
  await p.getByTestId('forward').click();
  await expect.poll(() => idx(a)).toBe(ia + 1);
  await p.getByTestId('backward').click();
  await expect.poll(() => idx(a)).toBe(ia);

  // lock → no longer draggable; unlock again
  await p.getByTestId('lock').click();
  await expect.poll(async () => (await state(p)).doc.nodes.find((n) => n.id === a)!.locked).toBe(true);
  expect((await box(p, a)).draggable).toBe(false);
  await layer(p, '甲字').locator('xpath=..').getByTestId('layer-lock').click();
  await expect.poll(async () => (await box(p, a)).draggable).toBe(true);

  // hide from the layers panel
  await layer(p, '乙字').locator('xpath=..').getByTestId('layer-hide').click();
  await expect.poll(async () => (await box(p, b)).visible).toBe(false);
  await layer(p, '乙字').locator('xpath=..').getByTestId('layer-hide').click();
  await expect.poll(async () => (await box(p, b)).visible).toBe(true);

  // flip
  await layer(p, '甲字').click();
  await p.getByTestId('flip-h').click();
  await expect.poll(async () => (await state(p)).doc.nodes.find((n) => n.id === a)!.scaleX).toBeLessThan(0);

  // duplicate, copy/paste, delete
  await p.getByTestId('duplicate').click();
  await expect.poll(async () => (await state(p)).doc.nodes.length).toBe(n0 + 1);
  await p.locator('[data-testid=canvas-2d]').focus().catch(() => {});
  await layer(p, '乙字').click();
  await p.keyboard.press('Control+c');
  await p.keyboard.press('Control+v');
  await expect.poll(async () => (await state(p)).doc.nodes.length).toBe(n0 + 2);
  await p.getByTestId('delete').click();
  await expect.poll(async () => (await state(p)).doc.nodes.length).toBe(n0 + 1);
  await ctx.close();
});
