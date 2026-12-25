import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useT } from '../i18n';
import { api } from '../lib/api';
import { idb, type LocalWork } from '../lib/idb';
import { exportJson, importJson } from '../lib/works';
import { Icon, LangSwitch, toast } from '../components/ui';

/** Local library grouped by year: the yearly collection / time capsule. */
export default function MyWorks() {
  const t = useT();
  const nav = useNavigate();
  const [works, setWorks] = useState<LocalWork[]>([]);
  const reload = () => idb.listWorks().then(setWorks);
  useEffect(() => {
    reload();
  }, []);
  const byYear = useMemo(() => {
    const m = new Map<number, LocalWork[]>();
    works.forEach((w) => m.set(w.year, [...(m.get(w.year) ?? []), w]));
    return [...m.entries()].sort((a, b) => b[0] - a[0]);
  }, [works]);
  const remove = async (w: LocalWork) => {
    if (!confirm(`${t('delete')} “${w.title}”?`)) return;
    if (w.serverId && w.ownerToken) await api.deleteWork(w.serverId, { workToken: w.ownerToken }).catch(() => {});
    await idb.deleteWork(w.id);
    reload();
  };
  return (
    <div className="min-h-full bg-cream paper-grain" data-testid="my-works">
      <header className="flex flex-wrap items-center gap-2 border-b-2 border-ink bg-paper px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Link to="/" className="btn btn-icon btn-ghost shrink-0" aria-label={t('back')}>
            <Icon name="home" />
          </Link>
          <h1 className="truncate whitespace-nowrap font-display text-xl sm:text-2xl">{t('myWorks')}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link to="/studio/3d" className="btn btn-primary shrink-0">
            <Icon name="plus" /> 3D
          </Link>
          <Link to="/studio/2d" className="btn btn-pine shrink-0">
            <Icon name="plus" /> 2D
          </Link>
          <label className="btn shrink-0 cursor-pointer">
            <Icon name="upload" /> <span className="hidden sm:inline">{t('importJson')}</span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const w = await importJson(f);
                  nav(`/studio/${w.kind}/${w.id}`);
                } catch (err) {
                  toast((err as Error).message, 'error');
                }
              }}
            />
          </label>
          <LangSwitch />
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-4">
        <p className="mb-4 max-w-2xl text-sm font-semibold text-ink-soft">{t('timeCapsuleDesc')}</p>
        {byYear.length === 0 && <p className="panel p-6 text-center font-bold">{t('emptyWorks')}</p>}
        {byYear.map(([year, list]) => (
          <section key={year} className="mb-8">
            <h2 className="mb-3 flex items-center gap-2 font-display text-3xl">
              {year} <span className="chip">{list.length}</span>
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {list.map((w) => (
                <article key={w.id} className="panel overflow-hidden" data-testid="work-card">
                  <Link to={`/studio/${w.kind}/${w.id}`} className="block">
                    {w.thumbnail || w.meta?.thumbnailUrl ? <img src={w.thumbnail ?? w.meta!.thumbnailUrl!} alt="" className="aspect-[1200/630] w-full border-b-2 border-ink object-cover" /> : <div className={`grid aspect-[1200/630] w-full place-items-center border-b-2 border-ink ${w.kind === '3d' ? 'bg-cranberry' : 'bg-pine'} font-display text-3xl text-paper`}>{w.kind.toUpperCase()}</div>}
                  </Link>
                  <div className="p-3">
                    <h3 className="truncate font-display text-lg">{w.title}</h3>
                    <p className="text-xs font-bold text-ink-soft">
                      {w.kind.toUpperCase()} · {new Date(w.updatedAt).toLocaleDateString()} · {w.serverId ? t('cloud') : t('local')}
                      {w.meta?.unlockAt && new Date(w.meta.unlockAt) > new Date() && (
                        <span className="ml-1 inline-flex items-center gap-0.5 text-cranberry">
                          <Icon name="lock" size={11} /> {new Date(w.meta.unlockAt).toLocaleDateString()}
                        </span>
                      )}
                    </p>
                    <div className="mt-2 flex gap-1">
                      <Link to={`/studio/${w.kind}/${w.id}`} className="btn !px-2 !py-1 text-xs">
                        {t('open')}
                      </Link>
                      {w.serverId && (
                        <Link to={`/w/${w.serverId}`} className="btn btn-icon !h-7 !w-7" aria-label={t('wishes')}>
                          <Icon name="message" size={14} />
                        </Link>
                      )}
                      <button className="btn btn-icon !h-7 !w-7" onClick={() => exportJson(w)} aria-label={t('exportJson')}>
                        <Icon name="download" size={14} />
                      </button>
                      <button className="btn btn-icon !h-7 !w-7" onClick={() => remove(w)} aria-label={t('delete')}>
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
