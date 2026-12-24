import { expect, test } from '@playwright/test';
import { ADMIN } from '../playwright.config';
import { session } from './helpers';

const SIZES = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
];

const PAGES: { path: string; ready: string }[] = [
  { path: '/', ready: 'region[name="modes"]' },
  { path: '/studio/3d', ready: '[data-testid="studio-3d"]' },
  { path: '/studio/2d', ready: '[data-testid="canvas-2d"]' },
  { path: '/workshop', ready: '[data-testid="workshop"]' },
  { path: '/tree', ready: '[data-testid="wish-home"]' },
  { path: '/privacy', ready: '[data-testid="legal-privacy"]' },
];

// runs once (desktop project) and walks every required resolution itself
test.describe('every page at every required resolution', () => {
  test.skip(({ isMobile }) => !!isMobile, 'iterates viewports itself');
  test.setTimeout(300_000);

  test('no horizontal overflow, no page errors', async ({ browser, request }) => {
    const created = await request.post('/api/works', {
      headers: { 'x-admin-token': ADMIN },
      data: { kind: '2d', title: 'E2E 的聖誕樹', ownerName: 'E2E', doc: { letters: { nickname: 'E2E', tree: 'snowy', sky: 'dusk', topper: 'star' } } },
    });
    expect(created.status()).toBe(201);
    const treeId = (await created.json()).meta.id;
    const pages = [...PAGES, { path: `/t/${treeId}`, ready: '[data-testid="tree-title"]' }];

    for (const size of SIZES) {
      const mobile = size.width < 768;
      const ctx = await session(browser, { viewport: size, isMobile: mobile, hasTouch: mobile });
      const p = await ctx.newPage();
      const errors: string[] = [];
      p.on('pageerror', (e) => errors.push(`${p.url()} ${e.message}`));
      for (const pg of pages) {
        await p.goto(pg.path);
        const ready = pg.ready.startsWith('region') ? p.getByRole('region', { name: 'modes' }) : p.locator(pg.ready);
        await expect(ready, `${pg.path} @ ${size.width}`).toBeVisible({ timeout: 20_000 });
        await p.waitForTimeout(pg.path.includes('studio/3d') ? 1500 : 400);
        const overflow = await p.evaluate(() => document.scrollingElement!.scrollWidth - window.innerWidth);
        expect(overflow, `horizontal overflow on ${pg.path} @ ${size.width}×${size.height}`).toBeLessThanOrEqual(1);
        await p.screenshot({ path: test.info().outputPath(`${pg.path.replace(/\W+/g, '_') || 'home'}-${size.width}x${size.height}.png`) });
      }
      expect(errors).toEqual([]);
      await ctx.close();
    }
  });
});

test('low-end device: auto quality stays light and the 3D editor remains usable', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  // 2 cores / 2 GB, auto quality, nothing persisted from other tests
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 });
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 });
  });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.goto('/studio/3d');
  await expect(p.getByTestId('studio-3d')).toBeVisible({ timeout: 30_000 });
  await expect(p.getByTestId('quality')).toHaveValue(/low|medium/);

  // measure frame rate for the report (software GL in CI is slow; we only require that it renders)
  await p.waitForTimeout(3000);
  const fps = await p.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let n = 0;
        const t0 = performance.now();
        const tick = () => {
          n++;
          if (performance.now() - t0 < 2000) requestAnimationFrame(tick);
          else resolve((n * 1000) / (performance.now() - t0));
        };
        requestAnimationFrame(tick);
      }),
  );
  test.info().annotations.push({ type: 'fps (4× CPU throttle)', description: fps.toFixed(1) });
  expect(fps).toBeGreaterThan(1);

  // still interactive: switch to Low and hang an ornament
  await p.getByTestId('quality').selectOption('low');
  const before = await p.evaluate(() => (window as any).__cwEditor3D.getState().doc.ornaments.length);
  const item = p.getByTestId('tray-item').first();
  const b = (await item.boundingBox())!;
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down();
  await p.mouse.move(640, 300, { steps: 10 });
  await p.mouse.up();
  await expect.poll(() => p.evaluate(() => (window as any).__cwEditor3D.getState().doc.ornaments.length), { timeout: 20_000 }).toBe(before + 1);
  await ctx.close();
});
