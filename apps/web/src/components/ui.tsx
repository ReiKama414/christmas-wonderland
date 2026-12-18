import { useEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { nextChristmas } from '@cw/shared';
import { useT } from '../i18n';

// ------------------------------------------------------------------ toasts
interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'error' | 'success';
}
const useToasts = create<{ list: Toast[]; push: (t: Omit<Toast, 'id'>) => void; drop: (id: number) => void }>((set) => ({
  list: [],
  push: (t) => {
    const id = Date.now() + Math.random();
    set((s) => ({ list: [...s.list, { ...t, id }] }));
    setTimeout(() => set((s) => ({ list: s.list.filter((x) => x.id !== id) })), t.tone === 'error' ? 5200 : 2600);
  },
  drop: (id) => set((s) => ({ list: s.list.filter((x) => x.id !== id) })),
}));
export const toast = (text: string, tone: Toast['tone'] = 'info') => useToasts.getState().push({ text, tone });

export function Toaster() {
  const list = useToasts((s) => s.list);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[100] flex flex-col items-center gap-2 px-4" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} role={t.tone === 'error' ? 'alert' : 'status'} className={`toast-in panel pointer-events-auto max-w-md px-4 py-2 text-sm font-bold ${t.tone === 'error' ? '!bg-cranberry text-snow' : t.tone === 'success' ? '!bg-pine text-snow' : ''}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ primitives
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const t = useT();
  // keep the listener stable: a parent re-render during the same keydown (e.g. a zustand update
  // in another Escape handler) would otherwise swap listeners mid-dispatch and drop this one
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-night/60 sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`panel paper-grain flex max-h-[92vh] w-full flex-col overflow-hidden rounded-b-none sm:rounded-b-[14px] ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
        <div className="flex items-center justify-between border-b-2 border-ink px-4 py-3">
          <h2 className="section-title text-lg">{title}</h2>
          <button className="btn btn-icon btn-ghost" onClick={onClose} aria-label={t('close')}>
            <Icon name="close" />
          </button>
        </div>
        <div className="scroll-thin overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export function Slider({ label, value, min, max, step = 0.01, onChange, format, testId }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string; testId?: string }) {
  return (
    <label className="block">
      <span className="label flex justify-between">
        <span>{label}</span>
        <span className="tabular-nums normal-case tracking-normal">{format ? format(value) : value.toFixed(step >= 1 ? 0 : 2)}</span>
      </span>
      <input type="range" className="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} data-testid={testId} />
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div>
      {label && <span className="label">{label}</span>}
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} role="radio" aria-checked={value === o.value} aria-pressed={value === o.value} className="chip" onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toggle({ label, checked, onChange, testId }: { label: string; checked: boolean; onChange: (v: boolean) => void; testId?: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1 text-sm font-bold">
      <span>{label}</span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} data-testid={testId} onClick={() => onChange(!checked)} className={`relative h-6 w-11 shrink-0 rounded-full border-2 border-ink transition-colors ${checked ? 'bg-pine' : 'bg-cream'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full border-2 border-ink bg-snow transition-all ${checked ? 'left-5' : 'left-0.5'}`} />
      </button>
    </label>
  );
}

export const SWATCHES = ['#C8102E', '#8E1B2C', '#E8833A', '#E8B83A', '#D4A72C', '#1E6B47', '#3F6A2C', '#6E9A45', '#2A9D8F', '#2B5DAA', '#6E4AA8', '#E77FA6', '#F4EFE6', '#B8C2CC', '#5A4535', '#25232A'];

export function ColorRow({ label, value, onChange, swatches = SWATCHES }: { label: string; value: string; onChange: (v: string) => void; swatches?: string[] }) {
  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {swatches.map((c) => (
          <button key={c} aria-label={c} title={c} onClick={() => onChange(c)} className={`h-6 w-6 rounded-full border-2 ${value.toLowerCase() === c.toLowerCase() ? 'border-ink ring-2 ring-brass' : 'border-ink/40'}`} style={{ background: c }} />
        ))}
        <input type="color" aria-label={label} value={value.length === 7 ? value : '#ffffff'} onChange={(e) => onChange(e.target.value)} className="h-7 w-9 cursor-pointer rounded border-2 border-ink bg-snow p-0" />
      </div>
    </div>
  );
}

export function Section({ title, children, defaultOpen = true }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b-2 border-ink/15 py-3 last:border-0">
      <button className="flex w-full items-center justify-between text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <h3 className="section-title">{title}</h3>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} />
      </button>
      {open && <div className="mt-3 space-y-3">{children}</div>}
    </section>
  );
}

export function Countdown({ compact }: { compact?: boolean }) {
  const t = useT();
  const { locale } = useSettingsLocale();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const local = new Date();
  const isXmas = local.getMonth() === 11 && local.getDate() === 25;
  if (isXmas) return <span className="font-display text-brass">{t('merryChristmas')}</span>;
  const target = nextChristmas(now, -now.getTimezoneOffset());
  const ms = target.getTime() - now.getTime();
  const days = Math.ceil(ms / 86400000); // counted like the wish tree: the 24th says one day left
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  if (compact)
    return (
      <span className="tabular-nums" data-testid="countdown">
        {locale === 'zh-TW' ? `距離聖誕節 ${days} 天` : locale === 'ja' ? `クリスマスまで ${days} 日` : `${days} day${days === 1 ? '' : 's'} until Christmas`}
      </span>
    );
  return (
    <div className="flex items-end gap-3 tabular-nums" data-testid="countdown">
      <span className="text-xs font-extrabold uppercase tracking-widest opacity-80">{t('daysToChristmas')}</span>
      {[
        [d, 'D'],
        [h, 'H'],
        [m, 'M'],
        [s, 'S'],
      ].map(([v, u]) => (
        <span key={u as string} className="font-display text-2xl leading-none">
          {String(v).padStart(2, '0')}
          <span className="ml-0.5 font-ui text-[10px] font-extrabold opacity-70">{u}</span>
        </span>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ icons (hand-tuned line set)
const PATHS: Record<string, string> = {
  close: 'M6 6l12 12M18 6L6 18',
  undo: 'M9 7L4 12l5 5M4 12h11a5 5 0 010 10h-3',
  redo: 'M15 7l5 5-5 5M20 12H9a5 5 0 000 10h3',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  copy: 'M8 8h11v11H8zM5 16V5h11',
  share: 'M16 6l-4-4-4 4M12 2v13M5 12v8h14v-8',
  download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8z',
  play: 'M7 5l12 7-12 7z',
  pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0112 5c6 0 10 7 10 7a17 17 0 01-3 3.7M6.4 6.4C3.6 8.3 2 12 2 12s4 7 10 7a9.6 9.6 0 004.6-1.2',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 018 0v4',
  unlock: 'M6 11h12v10H6zM8 11V7a4 4 0 017.5-2',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  plus: 'M12 5v14M5 12h14',
  upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  text: 'M5 6V4h14v2M12 4v16M9 20h6',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9a1.5 1.5 0 100-.1',
  sparkle: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
  tree: 'M12 3l6 8h-3l4 6H5l4-6H6zM11 17h2v4h-2z',
  home: 'M3 11l9-8 9 8M5 9v12h14V9',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-1-3-2 .3-1.5-1.5.3-2-3-1-1 2h-2l-1-2-3 1 .3 2L5.6 7.3l-2-.3-1 3 2 1v2l-2 1 1 3 2-.3 1.5 1.5-.3 2 3 1 1-2h2l1 2 3-1-.3-2 1.5-1.5 2 .3 1-3-2-1z',
  chevronDown: 'M6 9l6 6 6-6',
  chevronUp: 'M6 15l6-6 6 6',
  chevronLeft: 'M15 6l-6 6 6 6',
  message: 'M4 5h16v11H9l-5 4z',
  gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C10 3 6 4 8 7M12 7c2-4 6-3 4 0',
  light: 'M9 18h6M10 21h4M12 3a6 6 0 00-3 11v2h6v-2a6 6 0 00-3-11z',
  group: 'M3 3h8v8H3zM13 13h8v8h-8zM7 11v4h6M17 13V9h-6',
  flip: 'M12 3v18M8 7L3 12l5 5zM16 7l5 5-5 5z',
  align: 'M4 4v16M8 7h10v4H8zM8 14h6v4H8z',
  magnet: 'M6 4v8a6 6 0 0012 0V4h-4v8a2 2 0 01-4 0V4z',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10z',
  star: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  refresh: 'M20 12a8 8 0 11-2.3-5.7M20 4v5h-5',
  wand: 'M4 20L16 8M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 11l.5 1 1 .5-1 .5-.5 1-.5-1-1-.5 1-.5z',
  brush: 'M14 4l6 6-8 8H6v-6zM4 20l2-2',
  crop: 'M6 2v16h16M2 6h16v16',
  users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M17 11a3 3 0 000-6M22 21a6 6 0 00-4-5.6',
  sun: 'M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v3M12 20v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1 12h3M20 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
  moon: 'M21 13A9 9 0 1111 3a7 7 0 0010 10z',
  video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3z',
  menu: 'M4 6h16M4 12h16M4 18h16',
};
export function Icon({ name, size = 18, className }: { name: keyof typeof PATHS | string; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={PATHS[name] ?? PATHS.sparkle} />
    </svg>
  );
}

export function LangSwitch() {
  const t = useT();
  const { locale } = useSettingsLocale();
  return (
    <select aria-label={t('language')} className="field !w-auto !min-h-0 py-1 text-xs font-bold" value={locale} onChange={(e) => setLocale(e.target.value as any)}>
      <option value="zh-TW">繁體中文</option>
      <option value="en">English</option>
      <option value="ja">日本語</option>
    </select>
  );
}
import { useSettings } from '../store/settings';
function useSettingsLocale() {
  return { locale: useSettings((s) => s.locale) };
}
function setLocale(locale: 'zh-TW' | 'en' | 'ja') {
  useSettings.getState().set({ locale });
}
