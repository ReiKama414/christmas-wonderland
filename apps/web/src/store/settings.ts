import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale, Quality } from '@cw/shared';
import { detectQuality } from '../lib/device';

interface Settings {
  locale: Locale;
  quality: Quality;
  qualityAuto: boolean;
  displayName: string;
  adminToken: string;
  clientToken: string;
  set: (p: Partial<Omit<Settings, 'set'>>) => void;
}

const guessLocale = (): Locale => {
  const l = (navigator.language || 'zh-TW').toLowerCase();
  if (l.startsWith('ja')) return 'ja';
  if (l.startsWith('zh')) return 'zh-TW';
  return 'en';
};

const randomToken = () => {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/[+/=]/g, '');
};

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      locale: guessLocale(),
      quality: detectQuality(),
      qualityAuto: true,
      displayName: '',
      adminToken: '',
      clientToken: randomToken(),
      set: (p) => set(p),
    }),
    {
      name: 'cw-settings',
      onRehydrateStorage: () => (s) => {
        if (s?.qualityAuto) s.quality = detectQuality();
      },
    },
  ),
);
