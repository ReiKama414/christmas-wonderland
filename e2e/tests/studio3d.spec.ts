import { expect, test, type Page } from '@playwright/test';
import { session } from './helpers';

type Doc = { ornaments: { id: string; scale: number; spin: number }[] };
const doc3d = (p: Page) => p.evaluate(() => (window as unknown as { __cwEditor3D: { getState(): { doc: Doc } } }).__cwEditor3D.getState().doc);
const ornCount = async (p: Page) => (await doc3d(p)).ornaments.length;

async function closeDialog(p: Page) {
  await p.getByRole('dialog').getByRole('button', { name: '關閉' }).click();
  await expect(p.getByRole('dialog')).toHaveCount(0);
}

async function openStudio(p: Page) {
  await p.goto('/studio/3d');
  await expect(p.getByTestId('studio-3d')).toBeVisible();
  await p.waitForFunction(() => !!(window as unknown as { __cwEditor3D?: unknown }).__cwEditor3D);
  await expect(p.locator('canvas').first()).toBeVisible();
  await p.waitForTimeout(2500); // first frames + textures
}

/** Drag the first tray item onto the middle of the tree. */
async function dragOntoTree(p: Page, index = 0, dy = 0) {
  const item = p.getByTestId('tray-item').nth(index);
  const from = (await item.boundingBox())!;
  const vp = p.viewportSize()!;
  await p.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await p.mouse.down();
  await p.mouse.move(vp.width / 2, vp.height * 0.42 + dy, { steps: 12 });
  await p.mouse.up();
}

test.describe('3D studio', () => {
  test.skip(({ isMobile }) => !!isMobile, 'covered by the mobile layout test');

  test('place, rotate and scale an ornament; save, reload, export PNG', async ({ browser }) => {
    const ctx = await session(browser, { admin: true, viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    await openStudio(p);
    const n0 = await ornCount(p);

    await dragOntoTree(p);
    await expect.poll(() => ornCount(p)).toBe(n0 + 1);
    await expect(p.getByTestId('ornament-panel')).toBeVisible();

    await p.getByTestId('orn-scale').fill('1.6');
    await p.getByTestId('orn-rotation').fill('0.5');
    await expect.poll(async () => (await doc3d(p)).ornaments.at(-1)!.scale).toBeCloseTo(1.6, 2);
    await expect.poll(async () => (await doc3d(p)).ornaments.at(-1)!.spin).toBeCloseTo(0.5, 2);

    // undo reverts the last change, redo brings it back
    await p.getByTestId('undo').click();
    await expect.poll(async () => (await doc3d(p)).ornaments.at(-1)!.spin).not.toBeCloseTo(0.5, 2);
    await p.getByTestId('redo').click();
    await expect.poll(async () => (await doc3d(p)).ornaments.at(-1)!.spin).toBeCloseTo(0.5, 2);

    await expect(p.getByTestId('save-state')).toHaveText('已儲存', { timeout: 10_000 });
    await p.reload();
    await p.waitForFunction(() => !!(window as unknown as { __cwEditor3D?: unknown }).__cwEditor3D);
    await expect.poll(() => ornCount(p)).toBe(n0 + 1);
    expect((await doc3d(p)).ornaments.at(-1)!.scale).toBeCloseTo(1.6, 2);

    // export a real PNG
    await p.keyboard.press('Escape');
    await p.getByTestId('open-export').click();
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60_000 }), p.getByTestId('export-image').click()]);
    const file = test.info().outputPath('studio3d.png');
    await dl.saveAs(file);
    const fs = await import('node:fs');
    expect(fs.readFileSync(file).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(fs.statSync(file).size).toBeGreaterThan(100_000);
    await ctx.close();
  });

  test('export a short video', async ({ browser }) => {
    test.setTimeout(240_000);
    const ctx = await session(browser, { admin: true, viewport: { width: 1280, height: 720 } });
    const p = await ctx.newPage();
    await openStudio(p);
    await p.getByTestId('open-export').click();
    await p.getByTestId('export-tab-video').click();
    await expect(p.getByTestId('video-caps')).toBeVisible();
    // shortest clip keeps the test fast
    const dur = p.getByRole('slider').first();
    await dur.fill('3');
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 220_000 }), p.getByTestId('export-video').click()]);
    const name = dl.suggestedFilename();
    expect(name).toMatch(/\.(webm|mp4|gif)$/);
    const file = test.info().outputPath(name);
    await dl.saveAs(file);
    const fs = await import('node:fs');
    expect(fs.statSync(file).size).toBeGreaterThan(20_000);
    await ctx.close();
  });

  test('share link: guest hangs a secret wish, sealed until unlock; co-editors sync live', async ({ browser }) => {
    test.setTimeout(180_000);
    const ownerCtx = await session(browser, { admin: true, viewport: { width: 1440, height: 900 } });
    const owner = await ownerCtx.newPage();
    await openStudio(owner);
    await owner.getByTestId('open-share').click();
    await owner.getByTestId('share-publish').click();
    const viewUrl = await owner.getByTestId('share-view-url').inputValue();
    const editUrl = await owner.getByTestId('share-edit-url').inputValue();
    expect(viewUrl).toMatch(/\/w\/[\w-]+$/);
    expect(editUrl).toContain('#edit=');
    await expect(owner.getByTestId('share-qr')).toBeVisible();
    await closeDialog(owner);
    const id = viewUrl.split('/w/')[1];

    // ---- guest (different browser session) hangs an ornament with a secret wish
    const guestCtx = await session(browser, { name: 'Mina', viewport: { width: 1440, height: 900 } });
    const guest = await guestCtx.newPage();
    await guest.goto(viewUrl);
    await expect(guest.getByTestId('work-page')).toBeVisible();
    await guest.waitForTimeout(2500);
    await guest.getByTestId('leave-wish').click();
    await guest.getByTestId('guest-design').first().click();
    await expect(guest.getByTestId('place-hint')).toBeVisible();
    const vp = guest.viewportSize()!;
    await guest.mouse.click(vp.width / 2, vp.height * 0.45);
    await guest.getByTestId('wish-body-input').fill('E2E-3D-SECRET merry christmas');
    await guest.getByTestId('send-wish').click();
    await expect(guest.getByTestId('leave-wish')).toBeVisible();

    // ---- nobody, not even the owner, receives the body before unlock
    const strangerCtx = await session(browser, {});
    const stranger = await strangerCtx.newPage();
    const before = await stranger.request.get(`/api/works/${id}/messages`);
    const beforeJson = await before.json();
    expect(beforeJson.messages).toHaveLength(1);
    expect(beforeJson.messages[0].locked).toBe(true);
    expect(JSON.stringify(beforeJson)).not.toContain('E2E-3D-SECRET');

    const ownerView = await ownerCtx.newPage();
    await ownerView.goto(viewUrl);
    await ownerView.getByTestId('open-wish-list').click();
    await expect(ownerView.getByTestId('wish-sealed').first()).toBeVisible();
    await expect(ownerView.locator('body')).not.toContainText('E2E-3D-SECRET');
    await ownerView.close();

    // ---- owner moves the unlock time into the past -> wishes open
    await owner.getByTestId('open-share').click();
    await owner.getByRole('radio', { name: '自訂解鎖時間' }).click();
    await owner.getByTestId('share-unlock').fill('2020-01-01T00:00');
    await owner.getByTestId('share-publish').click();
    await expect.poll(async () => JSON.stringify(await (await stranger.request.get(`/api/works/${id}/messages`)).json())).toContain('E2E-3D-SECRET');
    await closeDialog(owner);

    // ---- co-editor opens the edit link; owner's new ornament appears live
    const editorCtx = await session(browser, { name: 'Jun', viewport: { width: 1280, height: 800 } });
    const editor = await editorCtx.newPage();
    await editor.goto(editUrl);
    await expect(editor).toHaveURL(/\/studio\/3d\//);
    await editor.waitForFunction(() => !!(window as unknown as { __cwEditor3D?: unknown }).__cwEditor3D);
    await editor.waitForTimeout(2500);
    const before2 = await ornCount(editor);
    await dragOntoTree(owner, 1, 40);
    await expect.poll(() => ornCount(editor), { timeout: 15_000 }).toBe(before2 + 1);

    await Promise.all([ownerCtx.close(), guestCtx.close(), strangerCtx.close(), editorCtx.close()]);
  });
});

test('3D studio on a phone uses the bottom sheet and low-cost rendering', async ({ browser }) => {
  const ctx = await session(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  // a fresh phone must not inherit desktop settings: clear the stored quality
  await ctx.addInitScript(() => {
    try {
      const s = JSON.parse(localStorage.getItem('cw-settings') ?? '{}');
      if (s.state && !sessionStorage.getItem('q')) {
        s.state.qualityAuto = true;
        localStorage.setItem('cw-settings', JSON.stringify(s));
        sessionStorage.setItem('q', '1');
      }
    } catch {
      /* ignore */
    }
  });
  const p = await ctx.newPage();
  await p.goto('/studio/3d');
  await expect(p.getByTestId('studio-3d')).toBeVisible();
  await expect(p.getByTestId('quality')).not.toHaveValue(/high|ultra/);
  await p.getByTestId('open-scene-sheet').click();
  await expect(p.getByTestId('bottom-sheet')).toBeVisible();
  await p.screenshot({ path: test.info().outputPath('studio3d-mobile.png') });
  await ctx.close();
});
