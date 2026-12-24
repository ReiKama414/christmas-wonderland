import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { expect, test, type Download, type Page } from '@playwright/test';
import { session } from './helpers';

type Doc = { mode: string; room: { timeOfDay: string; wallpaper: string }; tree: { density: number; height: number }; ornaments: unknown[] };
const doc3d = (p: Page) => p.evaluate(() => (window as unknown as { __cwEditor3D: { getState(): { doc: Doc } } }).__cwEditor3D.getState().doc);

async function save(dl: Download, name: string) {
  const file = test.info().outputPath(name);
  await dl.saveAs(file);
  return readFileSync(file);
}
const pngSize = (b: Buffer) => ({ w: b.readUInt32BE(16), h: b.readUInt32BE(20) });
function jpegSize(b: Buffer) {
  expect(b.subarray(0, 2).toString('hex')).toBe('ffd8');
  for (let i = 2; i < b.length; ) {
    const marker = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error('no SOF');
}
/** Mean luminance of the 3D canvas. */
async function luminance(p: Page) {
  const png = PNG.sync.read(await p.locator('canvas').first().screenshot());
  let sum = 0;
  for (let i = 0; i < png.data.length; i += 16) sum += 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
  return sum / (png.data.length / 16);
}
async function setRange(p: Page, testId: string, value: number) {
  await p.getByTestId(testId).evaluate((el, v) => {
    const input = el as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, String(v));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

test.describe('3D studio modes and export options', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop layout');

  test('enhanced mode, day/night, presets, tree controls, photo / auto camera / showcase', async ({ browser }) => {
    const ctx = await session(browser, { admin: true, reducedMotion: 'no-preference' });
    const p = await ctx.newPage();
    await p.goto('/studio/3d');
    await p.waitForFunction(() => !!(window as any).__cwEditor3D);
    await expect(p.locator('canvas').first()).toBeVisible();
    await p.waitForTimeout(2500);

    await p.getByTestId('mode-enhanced').click();
    await expect.poll(async () => (await doc3d(p)).mode).toBe('enhanced');
    const panel = p.getByTestId('scene-panel');
    await expect(panel).toBeVisible();

    // day vs night actually changes the rendered light
    await panel.getByRole('radio', { name: '夜晚' }).click();
    await expect.poll(async () => (await doc3d(p)).room.timeOfDay).toBe('night');
    await p.waitForTimeout(800);
    const night = await luminance(p);
    await panel.getByRole('radio', { name: '白天' }).click();
    await expect.poll(async () => (await doc3d(p)).room.timeOfDay).toBe('day');
    await p.waitForTimeout(800);
    const day = await luminance(p);
    test.info().annotations.push({ type: 'luminance', description: `night ${night.toFixed(1)} / day ${day.toFixed(1)}` });
    expect(day).toBeGreaterThan(night * 1.15);

    // scene presets
    await p.getByTestId('preset-nordic-cabin').click();
    await expect.poll(async () => (await doc3d(p)).room.wallpaper).toBe('wood');
    await p.getByTestId('preset-tartan-lodge').click();
    await expect.poll(async () => (await doc3d(p)).room.wallpaper).toBe('plaid');

    // tree density and size
    await setRange(p, 'tree-density', 0.7);
    await expect.poll(async () => (await doc3d(p)).tree.density).toBeCloseTo(0.7, 2);
    await setRange(p, 'tree-height', 2.6);
    await expect.poll(async () => (await doc3d(p)).tree.height).toBeCloseTo(2.6, 1);

    // auto camera: the picture keeps moving until paused
    await p.getByTestId('cam-auto').click();
    await expect(p.getByTestId('stop-auto')).toBeVisible();
    const a = await p.locator('canvas').first().screenshot();
    await p.waitForTimeout(1200);
    const b = await p.locator('canvas').first().screenshot();
    expect(a.equals(b)).toBe(false);
    await p.getByTestId('stop-auto').click();
    await expect(p.getByTestId('stop-auto')).toHaveCount(0);

    // photo mode: editor chrome goes away, the shutter downloads a PNG
    await p.getByTestId('cam-photo').click();
    await expect(p.getByTestId('shutter')).toBeVisible();
    await expect(panel).toHaveCount(0);
    const [shot] = await Promise.all([p.waitForEvent('download'), p.getByTestId('shutter').click()]);
    const png = await save(shot, 'photo.png');
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    await p.getByRole('button', { name: '關閉', exact: true }).click();
    await expect(p.getByTestId('shutter')).toHaveCount(0);
    await expect(panel).toBeVisible();

    // showcase / fullscreen hides the whole UI
    await p.getByTestId('cam-showcase').click();
    await expect(p.getByTestId('exit-showcase')).toBeVisible();
    await expect(p.getByTestId('open-share')).toBeHidden();
    await p.getByTestId('exit-showcase').click();
    await expect(p.getByTestId('open-share')).toBeVisible();
    await ctx.close();
  });

  test('image ratios and sizes, JPG, transparent PNG, e-card, JSON backup round trip', async ({ browser }) => {
    test.setTimeout(150_000);
    const ctx = await session(browser, { admin: true });
    const p = await ctx.newPage();
    await p.goto('/studio/3d');
    await p.waitForFunction(() => !!(window as any).__cwEditor3D);
    await p.waitForTimeout(2500);
    const before = await doc3d(p);

    await p.getByTestId('open-export').click();
    const dlg = p.getByRole('dialog');
    const size = dlg.getByTestId('export-size');
    for (const [r, txt] of [
      ['1:1', '1080 × 1080px'],
      ['4:5', '1080 × 1350px'],
      ['9:16', '1080 × 1920px'],
      ['16:9', '1920 × 1080px'],
    ] as const) {
      await dlg.getByRole('radio', { name: r, exact: true }).click();
      await expect(size).toHaveText(txt);
    }
    const twoK = dlg.getByRole('button', { name: '2K' });
    if (await twoK.isEnabled()) {
      await twoK.click();
      await expect(size).toHaveText('2560 × 1440px');
      await dlg.getByRole('button', { name: '1080p' }).click();
    }
    await dlg.getByRole('radio', { name: '自訂' }).click();
    await dlg.getByRole('spinbutton').first().fill('800');
    await dlg.getByRole('spinbutton').nth(1).fill('600');
    await expect(size).toHaveText('800 × 600px');
    const [customDl] = await Promise.all([p.waitForEvent('download', { timeout: 60_000 }), dlg.getByTestId('export-image').click()]);
    expect(pngSize(await save(customDl, 'custom.png'))).toEqual({ w: 800, h: 600 });

    // JPG at 1:1
    await dlg.getByRole('radio', { name: '1:1', exact: true }).click();
    await dlg.getByRole('radio', { name: 'JPG' }).click();
    const [jpg] = await Promise.all([p.waitForEvent('download', { timeout: 60_000 }), dlg.getByTestId('export-image').click()]);
    expect(jpg.suggestedFilename()).toMatch(/\.jpg$/);
    expect(jpegSize(await save(jpg, 'square.jpg'))).toEqual({ w: 1080, h: 1080 });

    // transparent PNG at 9:16: real alpha, corners are see-through
    await dlg.getByRole('radio', { name: '9:16', exact: true }).click();
    await dlg.getByRole('radio', { name: 'PNG' }).click();
    await dlg.getByTestId('export-transparent').check();
    const [tp] = await Promise.all([p.waitForEvent('download', { timeout: 60_000 }), dlg.getByTestId('export-image').click()]);
    const img = PNG.sync.read(await save(tp, 'transparent.png'));
    expect({ w: img.width, h: img.height }).toEqual({ w: 1080, h: 1920 });
    expect(img.data[3]).toBe(0); // top-left alpha
    let opaque = 0;
    for (let i = 3; i < img.data.length; i += 4 * 97) if (img.data[i] > 200) opaque++;
    expect(opaque).toBeGreaterThan(100); // the tree itself is there

    // e-card
    await dlg.getByTestId('export-tab-ecard').click();
    const [card] = await Promise.all([p.waitForEvent('download', { timeout: 60_000 }), dlg.getByTestId('export-card').click()]);
    expect(card.suggestedFilename()).toMatch(/card\.png$/);
    expect((await save(card, 'card.png')).subarray(1, 4).toString()).toBe('PNG');

    // JSON backup → import creates a new local work with the same scene
    await dlg.getByTestId('export-tab-json').click();
    const [json] = await Promise.all([p.waitForEvent('download'), dlg.getByTestId('export-json').click()]);
    const data = JSON.parse((await save(json, 'backup.json')).toString('utf8'));
    expect(data.format).toBe('christmas-wonderland');
    expect(data.kind).toBe('3d');
    expect(data.doc.ornaments.length).toBe(before.ornaments.length);
    const url = p.url();
    await dlg.getByTestId('import-json').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...data, title: 'Imported E2E' })) });
    await expect.poll(() => p.url()).not.toBe(url);
    await p.waitForFunction(() => !!(window as any).__cwEditor3D);
    await expect.poll(async () => (await doc3d(p)).ornaments.length).toBe(before.ornaments.length);

    // a file that is not a backup is refused
    await p.getByTestId('open-export').click();
    await p.getByRole('dialog').getByTestId('export-tab-json').click();
    const url2 = p.url();
    await p.getByRole('dialog').getByTestId('import-json').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
    await expect(p.getByText('Not a Christmas Wonderland backup')).toBeVisible();
    expect(p.url()).toBe(url2);
    await ctx.close();
  });
});
