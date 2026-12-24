import { expect, test } from '@playwright/test';
import { session } from './helpers';
import { FONTS, fontName } from '../../apps/web/src/lib/fonts';

// Fonts removed in 1.1.0 (serif and novelty faces). Works saved before then still name them.
const RETIRED = { 'DM Serif Display': 'Fredoka', 'Cinzel Decorative': 'Fredoka', 'Mountains of Christmas': 'Gaegu', Pacifico: 'Caveat' };

test.describe('fonts in older works', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop layout');

  test('retired and unknown font names map to a current font', () => {
    for (const [old, now] of Object.entries(RETIRED)) expect(fontName(old)).toBe(now);
    for (const f of FONTS) expect(fontName(f)).toBe(f);
    expect(fontName(undefined)).toBe(FONTS[0]);
    expect(fontName('Comic Sans MS')).toBe(FONTS[0]);
    expect(FONTS.some((f) => /serif|inter|noto/i.test(f))).toBe(false);
  });

  test('a text node saved with a retired font is drawn and listed with its replacement', async ({ browser }) => {
    const ctx = await session(browser, { admin: true, viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    await p.goto('/studio/2d');
    await p.waitForFunction(() => !!(window as any).__cwEditor2D);
    await p.getByTestId('left-text').click();
    await p.getByTestId('text-input').fill('old font');
    await p.getByTestId('add-text').click();
    const id = await (await p.waitForFunction(() => (window as any).__cwEditor2D.getState().doc.nodes.find((n: any) => n.text === 'old font')?.id)).jsonValue();
    // what an older saved work looks like
    await p.evaluate((nid) => {
      const s = (window as any).__cwEditor2D.getState();
      s.commit({ k: 'node.upsert', node: { ...s.doc.nodes.find((n: any) => n.id === nid), fontFamily: 'Pacifico' } });
      s.set({ selection: [nid] });
    }, id);
    const drawn = () =>
      p.evaluate((nid) => {
        const st = (window as any).Konva.stages.find((x: any) => x.container().closest('[data-testid=canvas-2d]'));
        return st.findOne('#' + nid).fontFamily() as string;
      }, id);
    await expect.poll(drawn).toMatch(/^Caveat\b/);
    expect(await drawn()).not.toContain('Pacifico');
    await expect(p.getByTestId('node-font')).toHaveValue('Caveat');
    await ctx.close();
  });
});
