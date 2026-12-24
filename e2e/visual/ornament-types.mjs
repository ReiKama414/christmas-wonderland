// Contact sheet of every ornament type: 3D preview on top, 2D preview below. Usage: node visual/ornament-types.mjs [baseUrl]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:8787';
mkdirSync('visual/out', { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => localStorage.setItem('cw-settings', JSON.stringify({ state: { locale: 'en', quality: 'high', qualityAuto: false, adminToken: '', clientToken: 'types' }, version: 0 })));
const p = await ctx.newPage();
await p.goto(base + '/workshop');
await p.waitForTimeout(1200);
const types = await p.getByTestId('type-grid').getByRole('button').all();
const cells = [];
for (const t of types) {
  await t.click();
  await p.waitForTimeout(900);
  const shot = async (l) => 'data:image/png;base64,' + (await l.screenshot()).toString('base64');
  cells.push([await t.innerText(), await shot(p.locator('canvas').last()), await shot(p.getByTestId('preview-2d'))]);
}
const sheet = await b.newPage({ viewport: { width: 1600, height: 860 } });
await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(10,160px);font:12px sans-serif">${cells
  .map(([n, a, c]) => `<div style="height:430px">${[a, c].map((u) => `<div style="height:204px;background:url(${u}) center/160px auto no-repeat"></div>`).join('')}${n}</div>`)
  .join('')}</body>`);
await sheet.waitForTimeout(500);
await sheet.screenshot({ path: 'visual/compare/ornament-types.jpg', type: 'jpeg', quality: 88 });
await b.close();
