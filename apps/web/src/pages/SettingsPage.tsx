import { Link } from 'react-router-dom';
import type { Locale, Quality } from '@cw/shared';
import { useT } from '../i18n';
import { detectQuality, isMobile } from '../lib/device';
import { useSettings } from '../store/settings';
import { Icon, Segmented, Toggle } from '../components/ui';

export default function SettingsPage() {
  const t = useT();
  const s = useSettings();
  return (
    <div className="min-h-full bg-cream paper-grain" data-testid="settings">
      <header className="flex items-center gap-2 border-b-2 border-ink bg-paper px-4 py-3">
        <Link to="/" className="btn btn-icon btn-ghost" aria-label={t('back')}>
          <Icon name="home" />
        </Link>
        <h1 className="font-display text-2xl">{t('settings')}</h1>
      </header>
      <main className="mx-auto max-w-xl space-y-5 p-4">
        <section className="panel space-y-4 p-4">
          <Segmented<Locale> label={t('language')} value={s.locale} options={[{ value: 'zh-TW', label: '繁體中文' }, { value: 'en', label: 'English' }, { value: 'ja', label: '日本語' }]} onChange={(v) => s.set({ locale: v })} />
          <label className="block">
            <span className="label">{t('displayName')}</span>
            <input className="field" value={s.displayName} maxLength={40} onChange={(e) => s.set({ displayName: e.target.value })} />
          </label>
        </section>
        <section className="panel space-y-3 p-4">
          <Segmented<Quality>
            label={t('quality')}
            value={s.quality}
            options={(['low', 'medium', 'high', 'ultra'] as Quality[]).map((q) => ({ value: q, label: q[0].toUpperCase() + q.slice(1) }))}
            onChange={(v) => s.set({ quality: v, qualityAuto: false })}
          />
          <Toggle label="Auto" checked={s.qualityAuto} onChange={(v) => s.set({ qualityAuto: v, quality: v ? detectQuality() : s.quality })} />
          {isMobile() && <p className="text-xs text-ink-soft">{t('lowPowerNote')}</p>}
        </section>
      </main>
    </div>
  );
}
