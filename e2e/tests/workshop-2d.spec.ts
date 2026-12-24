import { deflateSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { session } from './helpers';

/** A 240×240 test "photo": a warm disc on a flat light background (good for auto background removal). */
function testPng(): Buffer {
  const W = 240;
  const H = 240;
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    for (let x = 0; x < W; x++) {
      const i = y * (W * 4 + 1) + 1 + x * 4;
      const inside = (x - 120) ** 2 + (y - 120) ** 2 < 80 ** 2;
      raw[i] = inside ? 200 : 236;
      raw[i + 1] = inside ? 90 + (x % 40) : 238;
      raw[i + 2] = inside ? 40 : 240;
      raw[i + 3] = 255;
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const v of b) c = crcTable[(c ^ v) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const PHOTO = { name: 'cat.png', mimeType: 'image/png', buffer: testPng() };

type Doc2 = { nodes: { id: string; type: string; text?: string }[] };
const doc2d = (p: Page) => p.evaluate(() => (window as unknown as { __cwEditor2D: { getState(): { doc: Doc2 } } }).__cwEditor2D.getState().doc);
const isPng = (file: string) => readFileSync(file).subarray(0, 8).toString('hex') === '89504e470d0a1a0a';

test('ornament workshop: upload a photo, remove background, save and use it in 3D', async ({ browser, isMobile }) => {
  test.skip(!!isMobile, 'desktop layout');
  const ctx = await session(browser, { admin: true, viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto('/workshop');
  await expect(p.getByTestId('workshop')).toBeVisible();
  await p.getByTestId('workshop-upload').setInputFiles(PHOTO);
  await expect(p.getByTestId('image-editor')).toBeVisible();
  await p.getByTestId('auto-remove-bg').click();
  await p.waitForTimeout(800);
  await p.getByTestId('image-editor-done').click();
  await expect(p.getByTestId('image-editor')).toHaveCount(0);
  await p.getByTestId('design-name').fill('E2E Kitty');
  await p.getByTestId('save-design').click();
  await expect(p.getByTestId('saved-designs').getByRole('button', { name: 'E2E Kitty' })).toBeVisible();

  await p.getByTestId('use-in-3d').click();
  await expect(p.getByTestId('studio-3d')).toBeVisible();
  await p.getByRole('tab', { name: /我的吊飾/ }).click();
  const item = p.getByTestId('tray-item').first();
  await expect(item).toBeVisible();
  const from = (await item.boundingBox())!;
  await p.waitForTimeout(2000);
  const before = await p.evaluate(() => (window as any).__cwEditor3D.getState().doc.ornaments.length);
  await p.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await p.mouse.down();
  await p.mouse.move(720, 380, { steps: 12 });
  await p.mouse.up();
  await expect.poll(() => p.evaluate(() => (window as any).__cwEditor3D.getState().doc.ornaments.length)).toBe(before + 1);
  const img = await p.evaluate(() => {
    const d = (window as any).__cwEditor3D.getState().doc;
    return d.designs[d.ornaments.at(-1).designId]?.image as string | null;
  });
  expect(img).toMatch(/^(data:image\/|\/uploads\/)/);
  await ctx.close();
});

test('2D free editor: add text, photo, undo/redo, reload and export', async ({ browser, isMobile }) => {
  test.skip(!!isMobile, 'desktop layout');
  const ctx = await session(browser, { admin: true, viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  await p.goto('/studio/2d');
  await expect(p.getByTestId('canvas-2d')).toBeVisible();
  await p.waitForFunction(() => !!(window as any).__cwEditor2D);
  const n0 = (await doc2d(p)).nodes.length;

  await p.getByTestId('left-text').click();
  await p.getByTestId('text-input').fill('E2E 聖誕快樂');
  await p.getByTestId('add-text').click();
  await expect.poll(async () => (await doc2d(p)).nodes.length).toBe(n0 + 1);
  expect((await doc2d(p)).nodes.at(-1)!.text).toBe('E2E 聖誕快樂');

  await p.getByTestId('left-upload').click();
  await p.getByTestId('upload-2d').setInputFiles(PHOTO);
  await expect(p.getByTestId('image-editor')).toBeVisible();
  await p.getByTestId('image-editor-done').click();
  await expect.poll(async () => (await doc2d(p)).nodes.length).toBe(n0 + 2);

  await p.locator('body').click({ position: { x: 5, y: 5 } });
  await p.keyboard.press('Control+z');
  await expect.poll(async () => (await doc2d(p)).nodes.length).toBe(n0 + 1);
  await p.keyboard.press('Control+y');
  await expect.poll(async () => (await doc2d(p)).nodes.length).toBe(n0 + 2);

  await expect(p.getByTestId('save-state')).toHaveText('已儲存', { timeout: 10_000 });
  await p.reload();
  await p.waitForFunction(() => !!(window as any).__cwEditor2D);
  await expect.poll(async () => (await doc2d(p)).nodes.length).toBe(n0 + 2);

  await p.getByTestId('open-export').click();
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60_000 }), p.getByTestId('export-image').click()]);
  const file = test.info().outputPath('studio2d.png');
  await dl.saveAs(file);
  expect(isPng(file)).toBe(true);
  await ctx.close();
});

test('legal pages are linked and readable in three languages', async ({ browser }) => {
  const ctx = await session(browser, {});
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('footer-privacy').click();
  await expect(p.getByTestId('legal-privacy')).toContainText('IP');
  await p.goto('/terms');
  await expect(p.getByTestId('legal-terms')).toContainText('禁止');
  await p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('cw-settings')!);
    s.state.locale = 'ja';
    localStorage.setItem('cw-settings', JSON.stringify(s));
  });
  await p.reload();
  await expect(p.getByTestId('legal-terms')).toContainText('利用規約');
  await ctx.close();
});
