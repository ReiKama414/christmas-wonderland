import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { assetDataUrl } from '@cw/shared';
import { pickL3, useT } from '../i18n';
import { api } from '../lib/api';
import { useSettings } from '../store/settings';
import { Countdown, Icon, LangSwitch, Modal } from '../components/ui';

type Door = { day: number; open: boolean; asset?: string; en?: string; zh?: string; ja?: string };

/** 24 doors; the server only sends the contents of doors whose day has come (in the visitor's time zone). */
export default function Advent() {
  const t = useT();
  const locale = useSettings((s) => s.locale);
  const [doors, setDoors] = useState<Door[]>([]);
  const [opened, setOpened] = useState<number[]>(() => JSON.parse(localStorage.getItem('advent-opened') ?? '[]'));
  const [show, setShow] = useState<Door | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    api
      .advent()
      .then((r) => setDoors(r.doors))
      .catch(() => setErr(true));
  }, []);
  const open = (d: Door) => {
    if (!d.open) return;
    const o = [...new Set([...opened, d.day])];
    setOpened(o);
    localStorage.setItem('advent-opened', JSON.stringify(o));
    setShow(d);
  };
  // shuffled but stable door layout
  const order = [7, 18, 3, 12, 22, 1, 15, 9, 20, 5, 13, 24, 10, 2, 17, 8, 21, 4, 14, 11, 19, 6, 16, 23];
  return (
    <div className="min-h-full bg-night text-paper" data-testid="advent">
      <header className="flex items-center gap-2 px-4 py-3">
        <Link to="/" className="btn btn-icon" aria-label={t('back')}>
          <Icon name="home" />
        </Link>
        <h1 className="font-display text-2xl">{t('advent')}</h1>
        <span className="flex-1" />
        <span className="chip">
          <Countdown compact />
        </span>
        <LangSwitch />
      </header>
      <main className="mx-auto max-w-4xl p-4">
        {err && <p className="panel p-4 text-ink">{t('failed')}</p>}
        <div className="grid grid-cols-4 gap-3 sm:grid-cols-6">
          {order.map((day) => {
            const d = doors.find((x) => x.day === day) ?? { day, open: false };
            const was = opened.includes(day);
            return (
              <button
                key={day}
                onClick={() => open(d)}
                disabled={!d.open}
                className={`relative aspect-square rounded-xl border-2 border-ink font-display text-2xl shadow-[3px_3px_0_#000] transition-transform ${d.open ? (was ? 'bg-paper text-ink' : 'bg-cranberry text-paper hover:-translate-y-0.5') : 'bg-[#3a2a22] text-paper/40'}`}
                aria-label={`${day}${d.open ? '' : ' ' + t('doorLocked')}`}
                data-testid={`door-${day}`}
                data-open={d.open}
              >
                {was && d.asset ? <img src={assetDataUrl(d.asset) ?? ''} alt="" className="absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] object-contain" /> : day}
                {!d.open && <Icon name="lock" size={14} className="absolute right-1.5 top-1.5" />}
              </button>
            );
          })}
        </div>
      </main>
      <Modal open={!!show} onClose={() => setShow(null)} title={`${t('advent')} · ${show?.day ?? ''}`}>
        {show && (
          <div className="text-center" data-testid="door-content">
            {show.asset && <img src={assetDataUrl(show.asset) ?? ''} alt="" className="mx-auto h-40 w-40" />}
            <p className="mt-3 font-display text-xl text-ink">{show.en ? pickL3(locale, { en: show.en, zh: show.zh ?? show.en, ja: show.ja ?? show.en }) : ''}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
