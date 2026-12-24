// Captures the app at reference-matched framing and the required viewports.
// Usage: node visual/capture.mjs [baseUrl] [outDir]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:8787';
const out = process.argv[3] ?? 'visual/out';
mkdirSync(out, { recursive: true });

const shots = [
  // reference video shows a ~1:1 crop of a landscape window
  { name: 'ref-3d-square', w: 1080, h: 1080, path: '/studio/3d?quality=high' },
  { name: '3d-1920x1080', w: 1920, h: 1080, path: '/studio/3d?quality=high' },
  { name: '3d-1440x900', w: 1440, h: 900, path: '/studio/3d?quality=high' },
  { name: '3d-1280x720', w: 1280, h: 720, path: '/studio/3d?quality=medium' },
  { name: '3d-768x1024', w: 768, h: 1024, path: '/studio/3d?quality=medium' },
  { name: '3d-390x844', w: 390, h: 844, path: '/studio/3d', mobile: true },
  { name: 'home-1920x1080', w: 1920, h: 1080, path: '/' },
  { name: 'home-390x844', w: 390, h: 844, path: '/', mobile: true },
  { name: '2d-1920x1080', w: 1920, h: 1080, path: '/studio/2d' },
  { name: '2d-1280x720', w: 1280, h: 720, path: '/studio/2d' },
  { name: '2d-390x844', w: 390, h: 844, path: '/studio/2d', mobile: true },
  { name: 'workshop-1440x900', w: 1440, h: 900, path: '/workshop' },
];
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const s of shots) {
  if (only && !only.test(s.name)) continue;
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 1, isMobile: !!s.mobile, hasTouch: !!s.mobile, locale: 'en-US' });
  await ctx.addInitScript((q) => { try { localStorage.setItem('cw-settings', JSON.stringify({ state: { locale: 'en', quality: q, qualityAuto: false, displayName: '', adminToken: '', clientToken: 'visual-' + Math.random() }, version: 0 })); } catch {} }, process.env.QUALITY ?? 'high');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(base + s.path + (process.env.DEBUG ? (s.path.includes('?') ? '&' : '?') + 'debug=' + process.env.DEBUG : ''), { waitUntil: 'networkidle' });
  await page.waitForTimeout(s.path.includes('3d') || s.path === '/' ? 6000 : 2500);
  await page.screenshot({ path: `${out}/${s.name}${process.env.QUALITY ? '-' + process.env.QUALITY : ''}${process.env.DEBUG ? '-' + process.env.DEBUG : ''}.png` });
  console.log(s.name, errors.length ? 'ERRORS: ' + errors.slice(0, 3).join(' | ') : 'ok');
  await ctx.close();
}
await browser.close();
