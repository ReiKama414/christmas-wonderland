import { expect, test } from '@playwright/test';
import { session } from './helpers';

test('2D wish tree: create, share, friend decorates, wishes stay private and sealed', async ({ browser }, info) => {
  const mobile = info.project.name.startsWith('mobile');
  const device = mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } };

  // ---- owner creates a tree
  const ownerCtx = await session(browser, { admin: true, ...device });
  const owner = await ownerCtx.newPage();
  await owner.goto('/tree');
  await owner.getByTestId('start-create').click();
  await owner.getByTestId('tree-nickname').fill('Rei');
  await owner.getByTestId('nick-next').click();
  await owner.getByTestId('wt-style-mint').click();
  await owner.getByTestId('wt-topper-bow').click();
  await owner.getByTestId('tree-next').click();
  await owner.getByTestId('wt-sky-night').click();
  await owner.getByTestId('create-tree').click();
  await expect(owner).toHaveURL(/\/t\/[\w-]+$/);
  await expect(owner.getByTestId('tree-title')).toHaveText('Rei 的聖誕樹');
  await expect(owner.getByTestId('wish-count')).toContainText('0');
  await expect(owner.getByTestId('dday')).toContainText('D-');
  const url = owner.url();

  await owner.getByTestId('share-tree').click();
  await expect(owner.getByTestId('tree-url')).toHaveValue(url);
  await expect(owner.getByTestId('tree-qr')).toBeVisible();
  await owner.keyboard.press('Escape');

  // ---- a friend opens the link in another session
  const friendCtx = await session(browser, { name: 'Mina', ...device });
  const friend = await friendCtx.newPage();
  await friend.goto(url);
  await expect(friend.getByTestId('decorate-tree')).toHaveText('幫 Rei 裝飾聖誕樹');
  await friend.getByTestId('decorate-tree').click();
  await friend.getByTestId('charm-penguin').click();
  await friend.getByTestId('charm-next').click();
  await friend.getByTestId('wish-text').fill('E2E-SECRET 聖誕快樂，Rei！');
  await expect(friend.getByTestId('wish-from')).toHaveValue('Mina');
  await friend.getByTestId('wish-send').click();
  await expect(friend.getByTestId('wish-sent')).toBeVisible();
  await friend.keyboard.press('Escape');
  await expect(friend.getByTestId('wish-charm')).toHaveCount(1);
  // the sender can re-read their own wish
  await friend.getByTestId('wish-charm').click();
  await expect(friend.getByTestId('wish-letter-body')).toContainText('E2E-SECRET');
  await friend.keyboard.press('Escape');

  // one wish per person (per IP) on the same tree
  await friend.getByTestId('decorate-tree').click();
  await friend.getByTestId('charm-next').click();
  await friend.getByTestId('wish-text').fill('second try');
  await friend.getByTestId('wish-send').click();
  await expect(friend.getByRole('alert')).toContainText('每人一則');
  await friend.keyboard.press('Escape');

  // ---- the owner sees the charm live, but it is sealed until Christmas
  await expect(owner.getByTestId('wish-charm')).toHaveCount(1);
  await expect(owner.getByTestId('wish-count')).toContainText('1');
  await owner.getByTestId('wish-charm').click();
  await expect(owner.getByTestId('wish-locked')).toBeVisible();
  await expect(owner.locator('body')).not.toContainText('E2E-SECRET');
  await owner.keyboard.press('Escape');

  // ---- a stranger never receives the body
  const strangerCtx = await session(browser, { ...device });
  const stranger = await strangerCtx.newPage();
  const apiResp = stranger.waitForResponse((r) => r.url().includes('/messages') && r.request().method() === 'GET');
  await stranger.goto(url);
  expect(await (await apiResp).text()).not.toContain('E2E-SECRET');
  await stranger.getByTestId('wish-charm').click();
  await expect(stranger.getByTestId('wish-private')).toBeVisible();

  // ---- owner opens wishes right away -> owner can read, strangers still cannot
  await owner.getByTestId('style-tree').click();
  await owner.getByRole('button', { name: '馬上就能看' }).click();
  await owner.getByTestId('style-save').click();
  await owner.getByTestId('wish-charm').click();
  await expect(owner.getByTestId('wish-letter-body')).toContainText('E2E-SECRET');
  await owner.keyboard.press('Escape');
  await stranger.reload();
  await stranger.getByTestId('wish-charm').click();
  await expect(stranger.getByTestId('wish-private')).toBeVisible();
  await expect(stranger.locator('body')).not.toContainText('E2E-SECRET');

  // ---- owner closes decorating
  await owner.getByTestId('style-tree').click();
  await owner.getByTestId('allow-decorate').uncheck();
  await owner.getByTestId('style-save').click();
  await stranger.reload();
  await expect(stranger.getByTestId('decorate-tree')).toBeDisabled();

  // owner can save the tree as a PNG
  const [dl] = await Promise.all([owner.waitForEvent('download'), owner.getByTestId('save-image').click()]);
  expect(dl.suggestedFilename()).toMatch(/\.png$/);
  const fs = await import('node:fs');
  const file = `test-results/wish-tree-export-${info.project.name}.png`;
  await dl.saveAs(file);
  const head = fs.readFileSync(file).subarray(0, 8);
  expect(head.toString('hex')).toBe('89504e470d0a1a0a');
  expect(fs.statSync(file).size).toBeGreaterThan(50_000);

  // old-style /w/:id links land on the wish tree
  await stranger.goto(url.replace('/t/', '/w/'));
  await expect(stranger).toHaveURL(/\/t\//);

  await owner.screenshot({ path: `test-results/wish-tree-owner-${info.project.name}.png` });
  await Promise.all([ownerCtx.close(), friendCtx.close(), strangerCtx.close()]);
});
