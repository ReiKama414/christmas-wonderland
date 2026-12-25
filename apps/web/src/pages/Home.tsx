import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { treeSvg as wishTreeSvg } from '../letters/scene';
import { defaultDoc3D, defaultDoc2D, uid, type Doc3D, type WorkMeta } from '@cw/shared';
import { svgDataUrl } from '../lib/compose';
import { treeSvg } from '../two/painters';
import { useT } from '../i18n';
import { api } from '../lib/api';
import { useSettings } from '../store/settings';
import { Countdown, Icon, LangSwitch } from '../components/ui';

const HomeScene = lazy(() => import('./home/HomeScene'));

export function Home() {
  const t = useT();
  const quality = useSettings((s) => s.quality);
  const [gallery, setGallery] = useState<WorkMeta[]>([]);
  const [webgl] = useState(() => {
    try {
      return !!document.createElement('canvas').getContext('webgl2');
    } catch {
      return false;
    }
  });
  useEffect(() => {
    api
      .gallery()
      .then((r) => setGallery(r.works.slice(0, 8)))
      .catch(() => setGallery([]));
  }, []);
  const wishArt = useMemo(() => wishTreeSvg('pink', 'star', { id: 'home-wish' }), []);
  const tree2d = useMemo(() => {
    const d = defaultDoc2D('pink-sweet');
    return svgDataUrl(treeSvg(d.tree, 'pink-sweet', 420, 520));
  }, []);
  return (
    <div className="relative min-h-full overflow-x-hidden bg-night text-paper">
      {/* immersive backdrop: the living room itself, slowly drifting */}
      <div className="fixed inset-0" aria-hidden>
        {webgl ? (
          <Suspense fallback={null}>
            <HomeScene quality={quality === 'ultra' || quality === 'high' ? 'medium' : quality} />
          </Suspense>
        ) : (
          <div className="h-full w-full bg-[radial-gradient(ellipse_at_50%_70%,#5a2a12,#15100c_70%)]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-night/70 via-night/10 to-night/85" />
        <div className="absolute inset-y-0 left-0 w-2/3 bg-gradient-to-r from-night/65 to-transparent" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-4 pb-10 pt-4 sm:px-6">
        <nav className="flex flex-wrap items-center justify-between gap-2" aria-label="main">
          <Link to="/" className="flex items-center gap-2 font-display text-xl text-paper">
            <img src="/favicon.svg" alt="" width={30} height={30} />
            <span className="hidden sm:inline">{t('appName')}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-1.5">
            <Link to="/workshop" className="btn btn-ghost !text-paper hover:!bg-paper/10">
              <Icon name="wand" /> <span className="hidden sm:inline">{t('workshop')}</span>
            </Link>
            <Link to="/works" className="btn btn-ghost !text-paper hover:!bg-paper/10">
              <Icon name="layers" /> <span className="hidden sm:inline">{t('myWorks')}</span>
            </Link>
            <Link to="/advent" className="btn btn-ghost !text-paper hover:!bg-paper/10">
              <Icon name="calendar" /> <span className="hidden sm:inline">{t('advent')}</span>
            </Link>
            <Link to="/settings" className="btn btn-ghost !text-paper hover:!bg-paper/10" aria-label={t('settings')}>
              <Icon name="settings" />
            </Link>
            <LangSwitch />
          </div>
        </nav>

        <header className="mt-[12vh] max-w-2xl">
          <p className="mb-3 inline-block rotate-[-2deg] rounded-md border-2 border-ink bg-brass px-3 py-1 font-extrabold uppercase tracking-wider text-ink shadow-[3px_3px_0_#2a1c14]">
            <Countdown compact />
          </p>
          <h1 className="font-display text-5xl leading-[1.05] text-paper drop-shadow-[0_3px_0_rgba(0,0,0,0.35)] sm:text-7xl">{t('appName')}</h1>
          <p className="mt-4 max-w-xl text-lg font-semibold text-paper [text-shadow:0_1px_6px_rgba(0,0,0,0.7)]">{t('tagline')}</p>
        </header>

        <section className="mt-10 grid gap-5 md:grid-cols-2" aria-label="modes">
          <Link to="/studio/3d" className="group panel paper-grain relative flex min-h-56 overflow-hidden !bg-paper text-ink transition-transform hover:-translate-y-1" data-testid="enter-3d">
            <div className="relative z-10 flex max-w-[56%] flex-col justify-between p-5 lg:max-w-[58%]">
              <div>
                <span className="chip !bg-cranberry !text-snow">3D</span>
                <h2 className="mt-3 font-display text-2xl sm:text-3xl">{t('enter3d')}</h2>
                <p className="mt-2 text-sm font-semibold text-ink-soft">{t('enter3dDesc')}</p>
              </div>
              <span className="btn btn-primary mt-4 self-start">
                {t('open')} <Icon name="chevronDown" className="-rotate-90" />
              </span>
            </div>
            <svg viewBox="0 0 200 220" className="pointer-events-none absolute -right-4 bottom-0 h-[100%] w-[44%] object-cover transition-transform group-hover:scale-105 lg:h-[115%] lg:w-auto" preserveAspectRatio="xMaxYMax slice" aria-hidden>
              <rect x="0" y="0" width="200" height="220" fill="#7a1e22" />
              <path d="M0 0h40v220H0z" fill="#a3121e" />
              <path d="M12 0v220M26 0v220" stroke="#7a0c15" strokeWidth="4" />
              <rect x="60" y="30" width="80" height="90" fill="#0f1a33" stroke="#e9dfbf" strokeWidth="6" />
              {[...Array(14)].map((_, i) => (
                <circle key={i} cx={64 + ((i * 37) % 72)} cy={36 + ((i * 53) % 80)} r="1.6" fill="#fff" opacity="0.8" />
              ))}
              <path d="M100 70l40 62h-14l26 40h-16l22 34H42l22-34H48l26-40H60z" fill="#2f5a2a" stroke="#1b3518" strokeWidth="3" />
              <path d="M100 58l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#e7b93e" />
              {[
                [88, 110, '#c8102e'],
                [116, 128, '#e7b93e'],
                [80, 150, '#2b5daa'],
                [124, 168, '#c8102e'],
                [96, 186, '#e7b93e'],
              ].map(([x, y, c], i) => (
                <circle key={i} cx={x as number} cy={y as number} r="6" fill={c as string} stroke="#2a1c14" strokeWidth="1.5" />
              ))}
              <rect x="92" y="206" width="16" height="14" fill="#5a3a22" />
            </svg>
          </Link>

          <Link to="/tree" className="group panel paper-grain relative flex min-h-56 overflow-hidden !bg-cream text-ink transition-transform hover:-translate-y-1" data-testid="enter-2d">
            <div className="relative z-10 flex max-w-[60%] flex-col justify-between p-5">
              <div>
                <span className="chip !bg-pine !text-snow">2D</span>
                <h2 className="mt-3 font-display text-3xl">{t('enter2d')}</h2>
                <p className="mt-2 text-sm font-semibold text-ink-soft">{t('enter2dDesc')}</p>
              </div>
              <span className="btn btn-pine mt-4 self-start">
                {t('open')} <Icon name="chevronDown" className="-rotate-90" />
              </span>
            </div>
            <div aria-hidden className="absolute -right-4 bottom-0 h-[108%] w-[48%] transition-transform group-hover:rotate-2" dangerouslySetInnerHTML={{ __html: wishArt }} />
          </Link>
        </section>

        <section className="mt-8 flex flex-wrap gap-3" aria-label="more">
          <Link to="/studio/2d" className="btn btn-gold" data-testid="enter-2d-editor">
            {t('freeEditor2d')}
          </Link>
          <Link to="/workshop" className="btn btn-gold">
            <Icon name="wand" /> {t('workshop')}
          </Link>
          <Link to="/advent" className="btn">
            <Icon name="calendar" /> {t('advent')}
          </Link>
          <Link to="/works" className="btn">
            <Icon name="layers" /> {t('myWorks')} · {t('timeCapsule')}
          </Link>
        </section>

        {gallery.length > 0 && (
          <section className="mt-12" aria-label={t('gallery')}>
            <h2 className="mb-3 font-display text-2xl">{t('gallery')}</h2>
            <div className="scroll-thin flex gap-4 overflow-x-auto pb-3">
              {gallery.map((w) => (
                <Link key={w.id} to={`/w/${w.id}`} className="panel w-56 shrink-0 overflow-hidden !bg-paper text-ink">
                  {w.thumbnailUrl ? <img src={w.thumbnailUrl} alt="" className="aspect-[1200/630] w-full border-b-2 border-ink object-cover" /> : <div className="aspect-[1200/630] w-full border-b-2 border-ink bg-pine" />}
                  <div className="p-2.5">
                    <div className="truncate font-display text-lg">{w.title}</div>
                    <div className="text-xs font-bold text-ink-soft">
                      {w.ownerName} · {w.kind.toUpperCase()} · {w.year}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
        <footer className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-12 text-xs font-semibold text-paper/60">
          <span>© {new Date().getFullYear()} {t('appName')} · {t('credits')}</span>
          <Link to="/terms" className="underline hover:text-paper" data-testid="footer-terms">
            {t('terms')}
          </Link>
          <Link to="/privacy" className="underline hover:text-paper" data-testid="footer-privacy">
            {t('privacy')}
          </Link>
        </footer>
      </div>
    </div>
  );
}

export function homeDoc(): Doc3D {
  const d = defaultDoc3D('enhanced');
  d.post.vignette = 0.5;
  d.room.wreath = true;
  d.ornaments = [];
  return { ...d, gifts: d.gifts.map((g) => ({ ...g, id: uid('g_') })) };
}
