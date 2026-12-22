import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { defaultDoc2D, nextChristmas, type Doc2D } from '@cw/shared';
import { api, ApiError } from '../lib/api';
import { idb, type LocalWork } from '../lib/idb';
import { createLocalWork, publishWork } from '../lib/works';
import { useSettings } from '../store/settings';
import { toast } from '../components/ui';
import { Backdrop, TreeView, useL } from './ui';
import { SKIES, TOPPERS, TREE_STYLES, skySvg, treeSvg } from './scene';
import { CHARMS, charmSvg } from './charms';
import { LangSwitch } from './WishTree';
import { LegalNote } from '../pages/Legal';

type Step = 'intro' | 'nick' | 'tree' | 'sky';

export default function WishHome() {
  const L = useL();
  const nav = useNavigate();
  const settings = useSettings();
  const [mine, setMine] = useState<LocalWork | null>(null);
  const [canCreate, setCanCreate] = useState<boolean>(true);
  const [step, setStep] = useState<Step>('intro');
  const [nick, setNick] = useState(settings.displayName);
  const [tree, setTree] = useState('fir');
  const [topper, setTopper] = useState('star');
  const [sky, setSky] = useState('night');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = `${L.appTitle} · Christmas Wonderland`;
    idb.listWorks().then((all) => setMine(all.find((w) => w.serverId && w.ownerToken && (w.doc as Doc2D).letters) ?? null));
    api
      .quota()
      .then((q) => setCanCreate(q.canCreate))
      .catch(() => {});
  }, [L.appTitle]);

  // a few charms hang on the intro tree so the idea reads at a glance
  const demo = useMemo(
    () =>
      ['cocoa', 'snowman', 'bunny', 'tangerine', 'present'].map((c, i) => ({
        index: [0, 2, 3, 7, 9][i],
        message: { id: 'demo' + i, workId: '', authorName: ['Mina', 'Jun', 'Yuna', 'Hao', 'Sora'][i], isSecret: true, locked: true, unlockAt: null, placement: { assetId: c }, status: 'approved' as const, createdAt: '' },
      })),
    [],
  );

  async function create() {
    const name = nick.trim();
    if (!name) return toast(L.needNick, 'error');
    setBusy(true);
    let w: LocalWork | null = null;
    try {
      const doc: Doc2D = { ...defaultDoc2D(), letters: { nickname: name, tree, sky, topper } };
      const title = L.treeOf(name);
      w = await createLocalWork('2d', doc, title);
      const tz = -new Date().getTimezoneOffset();
      w = await publishWork(w, { title, ownerName: name, visibility: 'unlisted', allowDecorate: true, requireApproval: false, unlockAt: nextChristmas(new Date(), tz).toISOString() });
      settings.set({ displayName: name });
      nav(`/t/${w.serverId}`);
    } catch (e) {
      if (w && !w.serverId) await idb.deleteWork(w.id);
      toast(e instanceof ApiError && e.code === 'IP_QUOTA_WORK' ? L.quotaTree : L.failed, 'error');
    } finally {
      setBusy(false);
    }
  }

  const steps: Step[] = ['nick', 'tree', 'sky'];
  const stepIdx = steps.indexOf(step);

  return (
    <Backdrop sky={sky}>
      <header className="wt-top">
        <Link to="/" className="wt-icon-btn" aria-label={L.home}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
            <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
          </svg>
        </Link>
        <LangSwitch />
      </header>

      <h1 className="wt-title mt-2 text-center">{step === 'intro' ? L.appTitle : nick.trim() ? L.treeOf(nick.trim()) : L.appTitle}</h1>
      {step === 'intro' && <p className="wt-sub mt-2 whitespace-pre-line text-center">{L.tagline}</p>}

      <div className="mt-3 w-full">
        <TreeView style={tree} topper={topper} items={step === 'intro' ? demo : []} />
      </div>

      <div className="mt-auto w-full pt-3" data-testid="wish-home">
        {step === 'intro' ? (
          <div className="flex flex-col gap-3">
            {mine ? (
              <>
                <button type="button" className="wt-btn wt-btn-primary" onClick={() => nav(`/t/${mine.serverId}`)} data-testid="go-my-tree">
                  {L.goMine}
                </button>
                {canCreate ? (
                  <button type="button" className="wt-btn wt-btn-secondary" onClick={() => setStep('nick')} data-testid="start-create">
                    {L.create}
                  </button>
                ) : (
                  <p className="rounded-xl bg-black/35 px-3 py-2 text-center text-xs font-bold text-paper/90" data-testid="quota-reached">
                    {L.quotaTree}
                  </p>
                )}
              </>
            ) : canCreate ? (
              <button type="button" className="wt-btn wt-btn-primary" onClick={() => setStep('nick')} data-testid="start-create">
                {L.create}
              </button>
            ) : (
              <>
                <p className="rounded-xl bg-black/35 px-3 py-2 text-center text-xs font-bold text-paper/90" data-testid="quota-reached">
                  {L.quotaTree}
                </p>
                <Link to="/works" className="wt-btn wt-btn-secondary text-center">
                  {L.goMine}
                </Link>
              </>
            )}
          </div>
        ) : (
          <div className="wt-card">
            <div className="mb-3 flex items-center justify-center gap-2" aria-hidden>
              {steps.map((s, i) => (
                <span key={s} className={`wt-dot ${i <= stepIdx ? 'on' : ''}`} />
              ))}
            </div>
            {step === 'nick' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!nick.trim()) return toast(L.needNick, 'error');
                  setStep('tree');
                }}
              >
                <label className="wt-label" htmlFor="wt-nick">
                  {L.nickname}
                </label>
                <input id="wt-nick" className="wt-input" value={nick} maxLength={20} onChange={(e) => setNick(e.target.value)} placeholder={L.nickPh} autoFocus data-testid="tree-nickname" />
                <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
                  <button type="button" className="wt-btn wt-btn-secondary" onClick={() => setStep('intro')}>
                    {L.back}
                  </button>
                  <button type="submit" className="wt-btn wt-btn-primary" data-testid="nick-next">
                    {L.next}
                  </button>
                </div>
              </form>
            )}
            {step === 'tree' && (
              <>
                <p className="wt-label">{L.chooseTree}</p>
                <div className="wt-opts" role="group" aria-label={L.chooseTree}>
                  {TREE_STYLES.map((s) => (
                    <button key={s.id} type="button" className="wt-opt" aria-pressed={tree === s.id} onClick={() => setTree(s.id)} data-testid={`wt-style-${s.id}`}>
                      <span className="wt-opt-img" dangerouslySetInnerHTML={{ __html: treeSvg(s.id, 'star', { id: 'mini-' + s.id }) }} />
                      {s.name[L.lang]}
                    </button>
                  ))}
                </div>
                <p className="wt-label">{L.chooseTopper}</p>
                <div className="wt-opts wt-opts-4" role="group" aria-label={L.chooseTopper}>
                  {TOPPERS.map((tp) => (
                    <button key={tp.id} type="button" className="wt-opt" aria-pressed={topper === tp.id} onClick={() => setTopper(tp.id)} data-testid={`wt-topper-${tp.id}`}>
                      {tp.name[L.lang]}
                    </button>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
                  <button type="button" className="wt-btn wt-btn-secondary" onClick={() => setStep('nick')}>
                    {L.back}
                  </button>
                  <button type="button" className="wt-btn wt-btn-primary" onClick={() => setStep('sky')} data-testid="tree-next">
                    {L.next}
                  </button>
                </div>
              </>
            )}
            {step === 'sky' && (
              <>
                <p className="wt-label">{L.chooseSky}</p>
                <div className="wt-opts wt-opts-4" role="group" aria-label={L.chooseSky}>
                  {SKIES.map((s) => (
                    <button key={s.id} type="button" className="wt-opt" aria-pressed={sky === s.id} onClick={() => setSky(s.id)} data-testid={`wt-sky-${s.id}`}>
                      <span className="wt-opt-sky" dangerouslySetInnerHTML={{ __html: skySvg(s.id, 'th-' + s.id) }} />
                      {s.name[L.lang]}
                    </button>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
                  <button type="button" className="wt-btn wt-btn-secondary" onClick={() => setStep('tree')}>
                    {L.back}
                  </button>
                  <button type="button" className="wt-btn wt-btn-primary" disabled={busy} onClick={create} data-testid="create-tree">
                    {busy ? L.making : L.create}
                  </button>
                </div>
                <LegalNote className="mt-3 text-center" />
              </>
            )}
          </div>
        )}
        {step === 'intro' && (
          <div className="wt-strip mt-4" aria-hidden>
            {CHARMS.slice(0, 12).map((c) => (
              <span key={c.id} dangerouslySetInnerHTML={{ __html: charmSvg(c.id, 44) }} />
            ))}
          </div>
        )}
      </div>
    </Backdrop>
  );
}
