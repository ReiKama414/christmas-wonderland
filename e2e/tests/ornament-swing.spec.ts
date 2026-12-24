import { expect, test } from '@playwright/test';
import { session } from './helpers';
import { stepSwing, type SwingState } from '../../apps/web/src/three/swing';

test.describe('ornament swing', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop layout');

  test('pendulum: oscillates, settles, never swings into the tree', () => {
    const st: SwingState = { ax: 0.25, az: 0.35, vx: 0.6, vz: 1.2 };
    let crossings = 0;
    let peakLate = 0;
    for (let i = 0; i < 60 * 8; i++) {
      const before = st.az;
      stepSwing(st, 1 / 60, 0, 1, 0);
      if (Math.sign(before) !== Math.sign(st.az)) crossings++;
      expect(st.ax).toBeGreaterThanOrEqual(-0.12);
      if (i > 60 * 6) peakLate = Math.max(peakLate, Math.abs(st.az));
    }
    expect(crossings, 'swings back and forth').toBeGreaterThan(4);
    expect(peakLate, 'comes to rest').toBeLessThan(0.02);
    // a bigger ornament swings more slowly
    const period = (scale: number) => {
      const s: SwingState = { ax: 0, az: 0.3, vx: 0, vz: 0 };
      let t = 0;
      while (s.az > 0) {
        stepSwing(s, 1 / 240, 0, scale, 0);
        t += 1 / 240;
      }
      return t;
    };
    expect(period(2)).toBeGreaterThan(period(1) * 1.2);
  });

  test('in the studio an ornament swings when it is moved, then calms down', async ({ browser }) => {
    test.setTimeout(120_000);
    const ctx = await session(browser, { admin: true, viewport: { width: 1280, height: 720 } });
    const p = await ctx.newPage();
    await p.goto('/studio/3d');
    await p.waitForURL(/\/studio\/3d\/lw_/);
    const id = await (await p.waitForFunction(() => {
      const first = (window as any).__cwEditor3D?.getState().doc?.ornaments[0]?.id as string | undefined;
      return first && (window as any).__cwScene3D?.swing(first) ? first : null;
    })).jsonValue();
    /** Widest sideways swing and the number of distinct positions seen within `ms`. */
    const watch = (ms: number) =>
      p.evaluate(
        async ([oid, span]) => {
          const seen = new Set<string>();
          let peak = 0;
          let minTilt = 1;
          const end = performance.now() + (span as number);
          while (performance.now() < end) {
            await new Promise((r) => requestAnimationFrame(r));
            const s = (window as any).__cwScene3D.swing(oid);
            seen.add(s.az.toFixed(4));
            peak = Math.max(peak, Math.abs(s.az));
            minTilt = Math.min(minTilt, s.ax);
          }
          return { positions: seen.size, peak, minTilt };
        },
        [id, ms] as const,
      );
    // Physics advances at most 1/30 s per frame, so a slow machine needs longer: wait for calm, not for a fixed time.
    await expect.poll(async () => (await watch(1500)).peak, { timeout: 60_000 }).toBeLessThan(0.06);
    await p.evaluate((oid) => {
      const s = (window as any).__cwEditor3D.getState();
      s.commit({ k: 'orn.update', id: oid, patch: { theta: s.doc.ornaments.find((o: any) => o.id === oid).theta + 0.2 } });
    }, id);
    const moved = await watch(1500);
    expect(moved.peak, 'moving it sets it swinging').toBeGreaterThan(0.12);
    expect(moved.positions).toBeGreaterThan(5);
    expect(moved.minTilt, 'branches stop it swinging into the tree').toBeGreaterThanOrEqual(-0.1201);
    await expect.poll(async () => (await watch(1500)).peak, { timeout: 60_000 }).toBeLessThan(0.06);
    await ctx.close();
  });
});
