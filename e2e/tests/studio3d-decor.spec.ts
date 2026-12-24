import { PNG } from 'pngjs';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { session } from './helpers';

type Doc = {
  ornaments: { designId: string }[];
  designs: Record<string, { type: string; baseColor: string }>;
  lights: { levels: boolean[] };
  gifts: { id: string; pattern: string; ribbon: string; w: number }[];
};
const doc3d = (p: Page) => p.evaluate(() => (window as any).__cwEditor3D.getState().doc as Doc);

async function openStudio(p: Page) {
  await p.goto('/studio/3d');
  await p.waitForURL(/\/studio\/3d\/lw_/);
  await p.waitForFunction(() => !!(window as any).__cwEditor3D);
  await p.waitForTimeout(2500); // first frames + textures
}
/** Share of canvas pixels that changed noticeably between two screenshots. */
function changed(a: Buffer, b: Buffer) {
  const x = PNG.sync.read(a);
  const y = PNG.sync.read(b);
  let n = 0;
  for (let i = 0; i < x.data.length; i += 4) if (Math.abs(x.data[i] - y.data[i]) + Math.abs(x.data[i + 1] - y.data[i + 1]) + Math.abs(x.data[i + 2] - y.data[i + 2]) > 60) n++;
  return n / (x.data.length / 4);
}
async function drag(p: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await p.mouse.move(from.x, from.y);
  await p.mouse.down();
  await p.mouse.move(to.x, to.y, { steps: 12 });
  await p.mouse.up();
}
async function centre(p: Page, testId: string) {
  const b = (await p.getByTestId(testId).first().boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

test.describe('3D decorating details', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop layout');

  test('tray: remove and restore, coloured stockings; light strings on and off', async ({ browser }) => {
    test.setTimeout(150_000);
    const ctx = await session(browser, { admin: true, viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    await openStudio(p);

    // reference mode uses the video's tray: a wooden bar across the bottom, Restore as a tile
    await expect(p.getByTestId('ornament-tray')).toHaveAttribute('data-variant', 'bar');
    await expect(p.getByTestId('tray-restore')).toBeInViewport({ ratio: 1 });
    // the 3D view ends where the tray begins, so nothing in the room is hidden behind it
    await expect
      .poll(async () => {
        const view = (await p.locator('canvas').first().boundingBox())!;
        const tray = (await p.getByTestId('ornament-tray').boundingBox())!;
        return Math.abs(view.y + view.height - tray.y);
      })
      .toBeLessThan(2);
    // × removes a tray ornament, Restore brings the defaults back
    const n = await p.getByTestId('tray-item').count();
    await p.getByTestId('tray-remove').first().click();
    await p.getByTestId('tray-remove').first().click();
    await expect(p.getByTestId('tray-item')).toHaveCount(n - 2);
    await p.getByTestId('tray-restore').click();
    await expect(p.getByTestId('tray-item')).toHaveCount(n);

    // upload as a yellow / white / pink stocking, then hang each one
    const photo = { name: 'pet.png', mimeType: 'image/png', buffer: PNG.sync.write(Object.assign(new PNG({ width: 64, height: 64 }), { data: Buffer.alloc(64 * 64 * 4, 180) })) };
    const colours = { stockingY: '#E8B83A', stockingW: '#F4EFE6', stockingP: '#E77FA6' };
    for (const [kind, colour] of Object.entries(colours)) {
      const before = (await doc3d(p)).ornaments.length;
      await p.getByTestId('tray-file').setInputFiles(photo);
      // every choice previews the uploaded photo, not a sample picture
      await expect(p.getByTestId('upload-kinds')).toHaveAttribute('data-preview', 'photo');
      await p.getByTestId(`upload-kind-${kind}`).click();
      await expect(p.getByRole('dialog')).toHaveCount(0);
      await drag(p, await centre(p, 'tray-item'), { x: 720, y: 400 });
      await expect.poll(async () => (await doc3d(p)).ornaments.length).toBe(before + 1);
      const d = await doc3d(p);
      const design = d.designs[d.ornaments.at(-1)!.designId];
      expect(design.type).toBe('stocking');
      expect(design.baseColor).toBe(colour);
    }

    // light strings: tap one to take it off, drag a new one onto that level
    await p.evaluate(() => (window as any).__cwEditor3D.getState().set({ selectedId: null }));
    await p.waitForTimeout(500);
    const on = async () => (await doc3d(p)).lights.levels.filter(Boolean).length;
    expect(await on()).toBe(5);
    let hitY = 0;
    for (let y = 250; y < 640 && !hitY; y += 5) {
      await p.mouse.click(790, y);
      if ((await on()) < 5) hitY = y;
    }
    expect(hitY, 'tapping a light string removes it').toBeGreaterThan(0);
    await p.getByTestId('tray-tab-lights').click();
    // strings sag, so the level under the pointer can be the neighbour's: follow the hover highlight
    const missing = (await doc3d(p)).lights.levels.indexOf(false);
    const from = await centre(p, 'tray-lights');
    await p.mouse.move(from.x, from.y);
    await p.mouse.down();
    const hovered = () => p.evaluate(() => (window as any).__cwEditor3D.getState().hoverLevel as number | null);
    for (let y = 640; y > 200 && (await hovered()) !== missing; y -= 10) await p.mouse.move(720, y);
    expect(await hovered()).toBe(missing);
    await p.mouse.up();
    await expect.poll(on).toBe(5);
    await ctx.close();
  });

  test('camera: zoom, pan and orbit change the view; gifts can be customised', async ({ browser }) => {
    test.setTimeout(120_000);
    const ctx = await session(browser, { admin: true, viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    await openStudio(p);
    const shot = () => p.locator('canvas').first().screenshot();

    // gifts: click one in the room, then change paper, ribbon and size
    const gifts = await p.evaluate(() => {
      const st = (window as any).__cwEditor3D.getState();
      return st.doc.gifts.map((g: { id: string }) => (window as any).__cwScene3D.screenOf(`gift:${g.id}`)).filter(Boolean) as { x: number; y: number }[];
    });
    expect(gifts.length).toBeGreaterThan(0);
    for (const { x, y } of gifts) {
      await p.mouse.click(x, y);
      if (await p.getByTestId('gift-panel').isVisible()) break;
      await p.waitForTimeout(150);
    }
    const panel = p.getByTestId('gift-panel');
    await expect(panel).toBeVisible();
    const before = await doc3d(p);
    await panel.getByRole('radio', { name: '圓點' }).click();
    await panel.getByRole('radio', { name: '條紋' }).click();
    await panel.getByRole('slider').first().fill('0.65');
    await expect.poll(async () => (await doc3d(p)).gifts.some((g) => g.pattern === 'stripes' && Math.abs(g.w - 0.65) < 0.01)).toBe(true);
    await panel.getByRole('button', { name: '刪除' }).click();
    await expect.poll(async () => (await doc3d(p)).gifts.length).toBe(before.gifts.length - 1);

    // the idle scene only flickers (fire, bulbs, snow); camera moves change far more of the picture
    const still = await shot();
    await p.waitForTimeout(400);
    const idle = changed(still, await shot());
    await p.mouse.move(1200, 250);
    for (let i = 0; i < 4; i++) await p.mouse.wheel(0, -240);
    await p.waitForTimeout(1200);
    const zoomed = await shot();
    expect(changed(still, zoomed)).toBeGreaterThan(Math.max(0.1, idle * 4));
    await drag(p, { x: 1250, y: 250 }, { x: 1050, y: 270 });
    await p.waitForTimeout(1200);
    const orbited = await shot();
    expect(changed(zoomed, orbited)).toBeGreaterThan(Math.max(0.1, idle * 4));
    await p.mouse.move(1250, 250);
    await p.mouse.down({ button: 'right' });
    await p.mouse.move(1130, 330, { steps: 10 });
    await p.mouse.up({ button: 'right' });
    await p.waitForTimeout(1200);
    expect(changed(orbited, await shot())).toBeGreaterThan(Math.max(0.1, idle * 4));
    await ctx.close();
  });

  test('video: camera path, music, transition and greeting end up in the file', async ({ browser }) => {
    test.setTimeout(300_000);
    const ctx = await session(browser, { admin: true, viewport: { width: 1280, height: 720 } });
    const p = await ctx.newPage();
    await openStudio(p);
    const player = await ctx.newPage();

    const render = async (opt: { path: string; music: string; transition: string; greeting: string; ratio: string }) => {
      await p.bringToFront();
      await p.getByTestId('open-export').click();
      await p.getByTestId('export-tab-video').click();
      const dlg = p.getByRole('dialog');
      await expect(dlg.getByTestId('video-caps')).toBeVisible();
      await dlg.getByRole('radio', { name: 'WebM' }).click();
      await dlg.getByRole('radio', { name: opt.ratio, exact: true }).click();
      await dlg.getByRole('radio', { name: opt.path, exact: true }).click();
      await dlg.getByRole('radiogroup', { name: '音樂' }).getByRole('radio', { name: opt.music, exact: true }).click();
      await dlg.getByRole('radiogroup', { name: '轉場' }).getByRole('radio', { name: opt.transition, exact: true }).click();
      await dlg.locator('textarea').fill(opt.greeting);
      await dlg.getByRole('slider').first().fill('3');
      const [w, h] = (await dlg.getByTestId('export-size').innerText()).match(/\d+/g)!.map(Number);
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 200_000 }), dlg.getByTestId('export-video').click()]);
      const file = test.info().outputPath(`${opt.ratio.replace(':', 'x')}-${dl.suggestedFilename()}`);
      await dl.saveAs(file);
      await dlg.getByRole('button', { name: '關閉' }).click();
      const buf = readFileSync(file);
      // play it back and read real frames
      const v = await player.evaluate(async (b64) => {
        const el = document.createElement('video');
        el.muted = true;
        el.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'video/webm' }));
        await new Promise((r, j) => ((el.onloadeddata = r), (el.onerror = () => j(new Error('cannot play')))));
        const c = document.createElement('canvas');
        c.width = 90;
        c.height = Math.round((90 * el.videoHeight) / el.videoWidth);
        const g = c.getContext('2d', { willReadFrequently: true })!;
        const at = async (t: number) => {
          el.currentTime = t;
          await new Promise((r) => (el.onseeked = r));
          g.drawImage(el, 0, 0, c.width, c.height);
          return [...g.getImageData(0, 0, c.width, c.height).data];
        };
        const first = await at(0.001);
        const a = await at(1);
        const b = await at(2);
        return { w: el.videoWidth, h: el.videoHeight, duration: el.duration, first, a, b, cw: c.width, ch: c.height };
      }, buf.toString('base64'));
      const lum = (d: number[]) => d.reduce((s, x, i) => s + (i % 4 < 3 ? x : 0), 0) / (d.length * 0.75);
      let moved = 0;
      for (let i = 0; i < v.a.length; i += 4) if (Math.abs(v.a[i] - v.b[i]) + Math.abs(v.a[i + 1] - v.b[i + 1]) + Math.abs(v.a[i + 2] - v.b[i + 2]) > 60) moved++;
      return { ...v, want: { w, h }, audio: buf.includes('A_OPUS') || buf.includes('A_VORBIS'), firstLum: lum(v.first), midLum: lum(v.a), moved: moved / (v.a.length / 4) };
    };

    // portrait short: orbiting camera, music, fade from black
    const orbit = await render({ ratio: '9:16', path: '環繞一圈', music: '音樂盒', transition: '淡入淡出', greeting: '聖誕快樂' });
    expect({ w: orbit.w, h: orbit.h }).toEqual(orbit.want);
    expect(orbit.h).toBeGreaterThan(orbit.w);
    expect(orbit.duration).toBeGreaterThan(2.7);
    expect(orbit.duration).toBeLessThan(3.5);
    expect(orbit.audio).toBe(true);
    expect(orbit.firstLum).toBeLessThan(orbit.midLum * 0.5);
    expect(orbit.moved).toBeGreaterThan(0.15);

    // landscape clip: no music, no transition, no greeting
    const plain = await render({ ratio: '16:9', path: '推近', music: '無', transition: '無', greeting: '' });
    expect({ w: plain.w, h: plain.h }).toEqual(plain.want);
    expect(plain.w).toBeGreaterThan(plain.h);
    expect(plain.audio).toBe(false);
    expect(plain.firstLum).toBeGreaterThan(plain.midLum * 0.7);
    await ctx.close();
  });
});
