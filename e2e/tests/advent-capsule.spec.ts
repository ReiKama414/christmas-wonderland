import { expect, test } from '@playwright/test';
import { session } from './helpers';

/** Same rule as the server: in December, door N opens on day N in the visitor's time zone. */
const shouldOpen = (day: number, offsetMin: number) => {
  const local = new Date(Date.now() + offsetMin * 60000);
  return local.getUTCMonth() === 11 && local.getUTCDate() >= day;
};

test('advent calendar: only doors whose day has come are sent and can be opened', async ({ browser }) => {
  const ctx = await session(browser, { timezoneId: 'Asia/Taipei' });
  const p = await ctx.newPage();
  const res = p.waitForResponse((r) => r.url().includes('/api/advent'));
  await p.goto('/advent');
  const body = (await (await res).json()) as { doors: { day: number; open: boolean; en?: string; asset?: string }[] };
  expect(body.doors).toHaveLength(24);
  for (const d of body.doors) {
    expect(d.open).toBe(shouldOpen(d.day, 480));
    // the server never sends the contents of a door that is still closed
    if (!d.open) expect(d.en ?? d.asset).toBeUndefined();
    else expect(d.en).toBeTruthy();
    await expect(p.getByTestId(`door-${d.day}`)).toHaveAttribute('data-open', String(d.open));
  }
  const locked = body.doors.find((d) => !d.open);
  if (locked) await expect(p.getByTestId(`door-${locked.day}`)).toBeDisabled();
  const open = body.doors.filter((d) => d.open);
  test.skip(!open.length, 'no door has opened yet (outside December)');
  const last = open.at(-1)!;
  await p.getByTestId(`door-${last.day}`).click();
  await expect(p.getByTestId('door-content')).toContainText(/\S/);
  await p.keyboard.press('Escape');
  await expect(p.getByTestId('door-content')).toHaveCount(0);
  // opened doors are remembered on this device and show their picture
  await p.reload();
  await expect(p.getByTestId(`door-${last.day}`).locator('img')).toBeVisible();
  await ctx.close();
});

test('time capsule: works are collected by year', async ({ browser }) => {
  const ctx = await session(browser);
  const p = await ctx.newPage();
  // a work made "last Christmas"
  await p.clock.setFixedTime(new Date('2025-12-24T20:00:00+08:00'));
  await p.goto('/studio/3d');
  await p.waitForURL(/\/studio\/3d\/lw_/);
  await expect(p.getByTestId('save-state')).toHaveText('已儲存', { timeout: 15_000 });
  // the clock belongs to the whole session: move it back to the present for the second work
  await ctx.clock.setFixedTime(new Date());
  const thisYear = new Date().getFullYear();
  const p2 = await ctx.newPage();
  await p.close();
  await p2.goto('/studio/2d');
  await p2.waitForURL(/\/studio\/2d\/lw_/);
  await expect(p2.getByTestId('save-state')).toHaveText('已儲存', { timeout: 15_000 });
  await p2.goto('/works');
  const years = p2.locator('[data-testid=my-works] section h2');
  await expect(years).toHaveCount(2);
  await expect(years.nth(0)).toContainText(String(thisYear));
  await expect(years.nth(1)).toContainText('2025');
  await expect(p2.locator('section', { has: p2.getByRole('heading', { name: /2025/ }) }).getByTestId('work-card')).toHaveCount(1);
  await ctx.close();
});
