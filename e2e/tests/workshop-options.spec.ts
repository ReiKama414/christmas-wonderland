import { expect, test, type Page } from '@playwright/test';
import { session } from './helpers';

const preview = (p: Page) => p.getByTestId('preview-2d').locator('img').getAttribute('src');
/** Runs an edit and waits until the 2D preview has been redrawn differently. */
async function changesPreview(p: Page, what: string, act: () => Promise<unknown>) {
  const before = await preview(p);
  await act();
  await expect.poll(() => preview(p), { message: `${what} changes the 2D preview` }).not.toBe(before);
  await p.waitForTimeout(200); // let the debounced render settle
}

test('ornament workshop: 19 types, shape, filters, effects, material, hook, 2D and 3D preview', async ({ browser, isMobile }) => {
  test.skip(!!isMobile, 'desktop layout');
  test.setTimeout(180_000);
  const ctx = await session(browser, { admin: true, viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('/workshop');
  await expect(p.getByTestId('preview-2d').locator('img')).toBeVisible();

  // every type draws its own picture in 2D, and the 3D preview follows
  const types = await p.getByTestId('type-grid').getByRole('button').all();
  expect(types).toHaveLength(19);
  const pictures = new Set<string>();
  for (const b of types) {
    await b.click();
    await p.waitForTimeout(350);
    pictures.add((await preview(p))!);
  }
  expect(pictures.size).toBe(19);
  const gl = p.locator('canvas').last();
  await expect(gl).toBeVisible();

  await p.getByTestId('type-photoTag').click();
  await p.waitForTimeout(600);
  const props = p.getByRole('complementary', { name: '屬性' });
  const photo3d = await gl.screenshot();
  await changesPreview(p, 'shape', () => props.getByRole('radio', { name: '愛心' }).click());
  await changesPreview(p, 'stroke', () => p.getByTestId('design-stroke').fill('18'));
  await changesPreview(p, 'opacity', () => props.getByRole('slider', { name: '透明度' }).fill('0.5'));
  await props.getByRole('button', { name: '濾鏡' }).click();
  await changesPreview(p, 'filter slider', () => props.getByRole('slider', { name: '色相' }).fill('90'));
  await changesPreview(p, 'filter preset', () => props.getByRole('button', { name: '黑白' }).click());
  await changesPreview(p, 'shadow', () => props.getByRole('slider', { name: '陰影' }).fill('1'));
  await changesPreview(p, 'glow', () => p.getByTestId('design-glow').fill('1'));
  await changesPreview(p, 'hook position', () => props.getByRole('slider', { name: 'X' }).fill('0.2'));

  // clicking the preview picks the hook too; back at the top centre the ornament hangs straight again
  const box = (await p.getByTestId('preview-2d').locator('img').boundingBox())!;
  await changesPreview(p, 'picked hook', () => p.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.3));

  await p.getByTestId('type-star').click();
  await p.waitForTimeout(800);
  expect(Buffer.compare(photo3d, await gl.screenshot())).not.toBe(0);

  // choices are saved with the design
  await props.getByRole('radio', { name: '金屬' }).click();
  await p.getByTestId('design-thickness').fill('0.8');
  await p.getByTestId('design-name').fill('Options');
  await p.getByTestId('save-design').click();
  // wait for the save to land in IndexedDB before reloading
  await expect(p.getByTestId('saved-designs').getByRole('button', { name: 'Options' })).toBeVisible();
  await p.reload();
  await p.getByTestId('saved-designs').getByRole('button', { name: 'Options' }).click();
  await expect(props.getByRole('radio', { name: '金屬' })).toBeChecked();
  await expect(p.getByTestId('design-thickness')).toHaveValue('0.8');
  await expect(p.getByTestId('design-stroke')).toHaveValue('18');
  expect(errors).toEqual([]);
  await ctx.close();
});

test('option names are translated in every language', async ({ browser, isMobile }) => {
  test.skip(!!isMobile, 'desktop layout');
  for (const [locale, material, shape] of [['zh-TW', '不織布', '六角形'], ['en', 'Felt', 'Hexagon'], ['ja', 'フェルト', '六角形']] as const) {
    const ctx = await session(browser, { locale, viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    await p.goto('/workshop');
    await expect(p.getByRole('radio', { name: material, exact: true })).toBeVisible();
    await expect(p.getByRole('radio', { name: shape, exact: true })).toBeVisible();
    await ctx.close();
  }
});

test('2D free editor: drag, rotate, scale, light string, snow and greeting card', async ({ browser, isMobile }) => {
  test.skip(!!isMobile, 'desktop layout');
  const ctx = await session(browser, { admin: true, viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto('/studio/2d');
  await p.waitForFunction(() => !!(window as any).__cwEditor2D);
  const doc = () => p.evaluate(() => (window as any).__cwEditor2D.getState().doc);
  await p.getByTestId('left-text').click();
  await p.getByTestId('text-input').fill('drag me');
  await p.getByTestId('add-text').click();
  const node = async () => (await doc()).nodes.find((n: any) => n.text === 'drag me');
  await expect.poll(node).toBeTruthy();
  const a = await node();
  const box = await p.evaluate((id) => {
    const st = (window as any).Konva.stages.find((s: any) => s.container().closest('[data-testid=canvas-2d]'));
    const r = st.findOne('#' + id).getClientRect();
    const c = st.container().getBoundingClientRect();
    return { x: c.left + r.x + r.width / 2, y: c.top + r.y + r.height / 2 };
  }, a.id);
  await p.mouse.move(box.x, box.y);
  await p.mouse.down();
  await p.mouse.move(box.x + 90, box.y - 110, { steps: 10 });
  await p.mouse.up();
  await expect.poll(async () => (await node()).x).toBeGreaterThan(a.x + 40);
  expect((await node()).y).toBeLessThan(a.y - 40);
  await p.getByTestId('node-rotation').fill('30');
  await p.getByTestId('node-scale').fill('1.5');
  await expect.poll(async () => (await node()).rotation).toBe(30);
  await expect.poll(async () => (await node()).scaleX).toBeCloseTo(1.5, 1);

  // switches really change the drawing
  const canvas = p.getByTestId('canvas-2d');
  await p.getByTestId('left-effects').click();
  for (const id of ['lights2d-toggle', 'snow2d-toggle']) {
    const was = await p.getByTestId(id).getAttribute('aria-checked');
    await p.getByTestId(id).click();
    await expect(p.getByTestId(id)).toHaveAttribute('aria-checked', was === 'true' ? 'false' : 'true');
  }
  const d = await doc();
  expect([d.lights.enabled, d.snow.enabled]).toEqual([false, false]);
  await p.waitForTimeout(400);
  const bare = await canvas.screenshot();
  await p.waitForTimeout(500);
  expect(Buffer.compare(bare, await canvas.screenshot()), 'nothing moves with lights and snow off').toBe(0);
  await p.getByTestId('left-card').click();
  await p.getByTestId('card-toggle').click();
  await p.getByTestId('card-title').fill('Happy Holidays');
  await p.waitForTimeout(400);
  expect(Buffer.compare(bare, await canvas.screenshot()), 'the card is drawn').not.toBe(0);
  expect((await doc()).card).toMatchObject({ enabled: true, title: 'Happy Holidays' });
  await ctx.close();
});
