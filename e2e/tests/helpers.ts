import type { Browser, BrowserContext } from '@playwright/test';
import { ADMIN } from '../playwright.config';

/** A fresh browser session with its own client token; `admin` sessions bypass IP quotas (the owner role in tests). */
export async function session(browser: Browser, opts: { admin?: boolean; name?: string; locale?: 'zh-TW' | 'en' | 'ja' } & Parameters<Browser['newContext']>[0] = {}): Promise<BrowserContext> {
  const { admin, name = '', locale = 'zh-TW', ...ctxOpts } = opts;
  const ctx = await browser.newContext({ reducedMotion: 'reduce', ...ctxOpts });
  const token = 'e2e-' + Math.random().toString(36).slice(2);
  await ctx.addInitScript(
    ([tok, adm, nm, loc]) => {
      try {
        if (!localStorage.getItem('cw-settings'))
          localStorage.setItem('cw-settings', JSON.stringify({ state: { locale: loc, quality: 'low', qualityAuto: false, displayName: nm, adminToken: adm, clientToken: tok }, version: 0 }));
      } catch {
        /* about:blank has no storage */
      }
    },
    [token, admin ? ADMIN : '', name, locale] as const,
  );
  return ctx;
}
