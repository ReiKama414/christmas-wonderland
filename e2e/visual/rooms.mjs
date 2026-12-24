// Room check on the real GPU: reference night, enhanced night and day, wide and square, plus a count of
// near-black pixels around the tree (software WebGL in the E2E suite does not show that defect).
// Usage: node visual/rooms.mjs [baseUrl] [outDir]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { PNG } from 'pngjs';

const base = process.argv[2] ?? 'http://localhost:8787';
const out = process.argv[3] ?? 'visual/out';
const qualities = (process.env.QUALITY ?? 'high').split(',');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let failed = false;
for (const q of qualities)
  for (const [size, w, h] of [['square', 1080, 1080], ['wide', 1920, 1080]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'en-US' });
    await ctx.addInitScript((quality) => localStorage.setItem('cw-settings', JSON.stringify({ state: { locale: 'en', quality, qualityAuto: false, displayName: '', adminToken: '', clientToken: 'rooms' }, version: 0 })), q);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + '/studio/3d' + (process.env.DEBUG ? '?debug=' + process.env.DEBUG : ''));
    await page.waitForURL(/\/studio\/3d\/lw_/);
    await page.waitForFunction(() => !!window.__cwEditor3D);
    for (const [name, mode, tod] of [['reference-night', 'reference', 'night'], ['enhanced-night', 'enhanced', 'night'], ['enhanced-day', 'enhanced', 'day']]) {
      await page.evaluate(([m, t]) => {
        const s = window.__cwEditor3D.getState();
        s.update ? s.update((d) => ({ ...d, mode: m, room: { ...d.room, timeOfDay: t } })) : window.__cwEditor3D.setState({ doc: { ...s.doc, mode: m, room: { ...s.doc.room, timeOfDay: t } } });
      }, [mode, tod]);
      await page.waitForTimeout(4500);
      const buf = await page.screenshot({ path: `${out}/room-${name}-${size}-${q}.png` });
      const img = PNG.sync.read(buf);
      let black = 0;
      // the tree's area, below the toolbar and above the hint buttons (dark UI text must not count)
      let measured = 0;
      const cx = Math.round(w / 2);
      for (let y = 60; y < 670; y++) for (let x = cx - 270; x < cx + 270; x++) {
          measured++;
          const i = (y * img.width + x) * 4;
          if (img.data[i] + img.data[i + 1] + img.data[i + 2] < 20) black++;
        }
      if (black || errors.length) failed = true;
      console.log(q, size, name, 'of', measured, 'black', black, errors.length ? errors.slice(0, 2) : '');
    }
    await ctx.close();
  }
await browser.close();
process.exit(failed ? 1 : 0);
