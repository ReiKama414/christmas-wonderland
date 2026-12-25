import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { defaultDoc3D, isDoc3D, uid, type Doc3D, type Ornament3D, type OrnamentDesign, type Quality } from '@cw/shared';
import { useOpt, useT } from '../i18n';
import { api } from '../lib/api';
import { idb, type LocalWork } from '../lib/idb';
import { RealtimeClient, type Peer } from '../lib/realtime';
import { createLocalWork, saveLocal } from '../lib/works';
import { isMobile } from '../lib/device';
import { treeTurn, useEditor3D, type CameraMode } from '../store/editor3d';
import { useSettings } from '../store/settings';
import { Scene3D, sceneApi, type VideoPath } from '../three/Scene';
import { STARTER_DESIGNS, referenceArrangement } from '../three/defaultDesigns';
import { resolveOverlap } from '../three/treeMath';
import { DesignThumb, LightStringIcon, OrnamentTray, type TrayItem, type TrayTab } from '../components/OrnamentTray';
import { ExportDialog, type ExportAdapter } from '../components/ExportDialog';
import { ShareDialog } from '../components/ShareDialog';
import { Icon, LangSwitch, toast } from '../components/ui';
import { GiftPanel, OrnamentPanel, ScenePanel } from './studio3d/Panels3D';

const REMOVED_KEY = 'tray3d-removed';

function referenceDoc(mode: 'reference' | 'enhanced'): Doc3D {
  const doc = defaultDoc3D(mode);
  const byId = Object.fromEntries(STARTER_DESIGNS.map((s) => [s.design.id, s.design]));
  for (const p of referenceArrangement()) {
    const d = byId[p.designId];
    if (!d) continue;
    doc.designs[d.id] = d;
    doc.ornaments.push({ id: uid('o_'), designId: d.id, u: p.u, theta: p.theta, depth: 0, scale: 1, tilt: 0, spin: 0 });
  }
  if (mode === 'reference') {
    // the reference video crowns the tree with a sitting cat photo instead of a star
    const top = byId['starter-meme-polite'];
    if (top) {
      doc.designs[top.id] = top;
      doc.tree.topper = 'design';
      doc.tree.topperDesignId = top.id;
    }
  }
  return doc;
}

async function thumbnailFromScene(): Promise<string | null> {
  if (!sceneApi.ready) return null;
  const c = await sceneApi.capture({ width: 1200, height: 630 });
  return c.toDataURL('image/jpeg', 0.82);
}

function TreeRotateControl({ resetKey }: { resetKey: string | undefined }) {
  const t = useT();
  const [deg, setDeg] = useState(0);
  const update = (next: number) => {
    const wrapped = ((next % 360) + 360) % 360;
    treeTurn.target = (wrapped * Math.PI) / 180;
    setDeg(wrapped);
  };
  useEffect(() => {
    treeTurn.target = 0;
    setDeg(0);
    return () => {
      treeTurn.target = 0;
    };
  }, [resetKey]);
  return (
    <div className="flex items-center gap-1 rounded-full border-2 border-ink bg-paper px-2 py-0.5 text-ink shadow-sm" data-testid="tree-rotate-control">
      <button
        className="rounded-full px-1.5 py-0.5 text-sm leading-none transition-colors hover:bg-ink/10 active:scale-95"
        onClick={() => update(deg - 45)}
        aria-label={`${t('rotateTree')} -45°`}
        title="-45°"
      >
        ↺
      </button>
      <span className="hidden text-[11px] font-extrabold sm:inline">{t('rotateTree')}</span>
      <input
        type="range"
        min={0}
        max={360}
        step={1}
        value={deg}
        onChange={(e) => update(Number(e.target.value))}
        aria-label={t('rotateTree')}
        className="h-1.5 w-20 cursor-pointer accent-crimson sm:w-24"
        data-testid="tree-rotate-slider"
      />
      <button
        className="min-w-[2.4rem] rounded-full px-1 py-0.5 text-center font-mono text-[11px] font-bold transition-colors hover:bg-ink/10 active:scale-95"
        onClick={() => update(0)}
        title={t('reset')}
        data-testid="tree-rotate-reset"
      >
        {deg}°
      </button>
      <button
        className="rounded-full px-1.5 py-0.5 text-sm leading-none transition-colors hover:bg-ink/10 active:scale-95"
        onClick={() => update(deg + 45)}
        aria-label={`${t('rotateTree')} +45°`}
        title="+45°"
      >
        ↻
      </button>
    </div>
  );
}

export default function Studio3D() {
  const { localId } = useParams();
  const [search] = useSearchParams();
  const nav = useNavigate();
  const t = useT();
  const opt = useOpt();
  const quality = useSettings((s) => s.quality);
  const setSettings = useSettings((s) => s.set);
  const st = useEditor3D();
  const { doc, selectedId, cameraMode, uiHidden, role } = st;
  const [work, setWork] = useState<LocalWork | null>(null);
  const [tab, setTab] = useState<TrayTab>('photo');
  const [myDesigns, setMyDesigns] = useState<OrnamentDesign[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [ghost, setGhostState] = useState<{ design: OrnamentDesign; u: number; theta: number } | null>(null);
  const ghostRef = useRef<typeof ghost>(null);
  const setGhost = (g: typeof ghost) => {
    ghostRef.current = g;
    setGhostState(g);
  };
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [moving, setMoving] = useState(false);
  const [giftId, setGiftId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'none' | 'scene' | 'props'>('none');
  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [mobile] = useState(isMobile);
  const rt = useRef<RealtimeClient | null>(null);
  const moveRef = useRef<{ id: string; pre: Doc3D; x: number; y: number; moved: boolean } | null>(null);
  const needsPut = useRef(false);
  const canEdit = role === 'owner' || role === 'editor';
  const enhanced = doc.mode === 'enhanced';

  // ------------------------------------------------------------ load / create
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!localId) {
        const mode = search.get('mode') === 'enhanced' ? 'enhanced' : 'reference';
        const w = await createLocalWork('3d', referenceDoc(mode), mode === 'enhanced' ? 'My Christmas Room' : 'Christmas Room');
        // keep ?quality= / ?debug= when the new work replaces the bare URL
        if (!cancelled) nav(`/studio/3d/${w.id}${location.search}`, { replace: true });
        return;
      }
      const w = await idb.getWork(localId);
      if (!w || !isDoc3D(w.doc)) {
        toast(t('notFound'), 'error');
        nav('/studio/3d', { replace: true });
        return;
      }
      let loaded = w;
      let r: typeof role = 'owner';
      if (w.serverId) {
        try {
          const env = await api.getWork(w.serverId, { workToken: w.ownerToken, editKey: w.editKey });
          r = env.role;
          loaded = await saveLocal(w, { doc: env.doc, meta: env.meta, title: env.meta.title });
        } catch {
          toast(t('local'), 'info');
        }
      }
      if (cancelled) return;
      setWork(loaded);
      st.load(loaded.doc as Doc3D);
      st.set({ localId: loaded.id, serverId: loaded.serverId, meta: loaded.meta, role: r, cameraMode: 'orbit', uiHidden: false });
    })();
    return () => {
      cancelled = true;
    };
  }, [localId]);

  useEffect(() => {
    idb.listDesigns().then(setMyDesigns);
    idb.getKv<string[]>(REMOVED_KEY).then((r) => setRemoved(r ?? []));
  }, []);

  // ------------------------------------------------------------ realtime co-editing
  useEffect(() => {
    if (!work?.serverId || !(work.ownerToken || work.editKey)) return;
    const client = new RealtimeClient(
      work.serverId,
      { workToken: work.ownerToken, editKey: work.editKey },
      {
        onOp: (op, _from, transient) => {
          if (!transient || op.k === 'orn.update') useEditor3D.getState().remote(op);
        },
        onDoc: (d) => isDoc3D(d) && useEditor3D.getState().set({ doc: d }),
        onMeta: (meta) => useEditor3D.getState().set({ meta }),
        onPeers: setPeers,
        onHello: (h) => useEditor3D.getState().set({ role: h.role }),
        onReject: () => toast(t('failed'), 'error'),
      },
    );
    rt.current = client;
    st.set({ sender: (op, transient) => client.send(op, transient) });
    return () => {
      client.close();
      rt.current = null;
      useEditor3D.getState().set({ sender: null });
    };
  }, [work?.serverId, work?.editKey, work?.ownerToken]);

  // ------------------------------------------------------------ autosave (local always; server PUT after undo/redo)
  useEffect(() => {
    if (!work) return;
    setSaveState('dirty');
    const h = setTimeout(async () => {
      setSaveState('saving');
      const next = await saveLocal(work, { doc });
      setWork((w) => (w ? { ...w, doc: next.doc, updatedAt: next.updatedAt } : w));
      if (needsPut.current && work.serverId && canEdit) {
        needsPut.current = false;
        await api.updateWork(work.serverId, { doc }, { workToken: work.ownerToken, editKey: work.editKey }).catch(() => {});
      }
      setSaveState('saved');
    }, 700);
    return () => clearTimeout(h);
  }, [doc]);

  // ------------------------------------------------------------ tray contents
  const trayItems: TrayItem[] = useMemo(() => {
    const starters = STARTER_DESIGNS.filter((s) => !removed.includes(s.design.id)).map((s) => ({ tab: s.tab, design: s.design, removable: true }) as TrayItem);
    const mine = myDesigns.map((d) => ({ tab: 'mine', design: d, removable: true }) as TrayItem);
    return [...starters, ...mine];
  }, [removed, myDesigns]);

  const removeTrayItem = async (id: string) => {
    if (myDesigns.some((d) => d.id === id)) {
      await idb.deleteDesign(id);
      setMyDesigns((l) => l.filter((d) => d.id !== id));
    } else {
      const r = [...removed, id];
      setRemoved(r);
      idb.setKv(REMOVED_KEY, r);
    }
  };
  const restoreTray = () => {
    setRemoved([]);
    idb.setKv(REMOVED_KEY, []);
    toast(t('restoreDone'), 'success');
  };

  // ------------------------------------------------------------ drag from tray / move ornaments
  const others = useCallback(() => useEditor3D.getState().doc.ornaments.map((o) => ({ u: o.u, theta: o.theta, scale: o.scale, id: o.id })), []);
  const onDragStart = (item: { kind: 'design'; design: OrnamentDesign } | { kind: 'lights' }, e: React.PointerEvent) => {
    if (!canEdit) return;
    e.preventDefault();
    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    st.set({ drag: item, selectedId: null });
    setGiftId(null);
    setDragPos({ x: e.clientX, y: e.clientY });
  };

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const s = useEditor3D.getState();
      if (s.drag) {
        setDragPos({ x: e.clientX, y: e.clientY });
        if (s.drag.kind === 'design') {
          const hit = sceneApi.raycastTree(e.clientX, e.clientY);
          if (hit) {
            const r = resolveOverlap(s.doc.tree, hit.u, hit.theta, others());
            setGhost({ design: s.drag.design, ...r });
          } else setGhost(null);
        } else {
          const lvl = sceneApi.nearestLevel(e.clientX, e.clientY);
          if (lvl !== s.hoverLevel) s.set({ hoverLevel: lvl });
        }
        return;
      }
      const m = moveRef.current;
      if (m) {
        if (!m.moved && Math.hypot(e.clientX - m.x, e.clientY - m.y) < 5) return;
        m.moved = true;
        const hit = sceneApi.raycastTree(e.clientX, e.clientY);
        if (!hit) return;
        const o = s.doc.ornaments.find((x) => x.id === m.id);
        const r = resolveOverlap(s.doc.tree, hit.u, hit.theta, others(), o?.scale ?? 1, m.id);
        s.commit({ k: 'orn.update', id: m.id, patch: r }, { transient: true });
      }
    };
    const up = () => {
      const s = useEditor3D.getState();
      if (s.drag) {
        if (s.drag.kind === 'design') {
          const g = ghostRef.current;
          if (g) {
            const known = s.doc.designs[g.design.id];
            const orn: Ornament3D = { id: uid('o_'), designId: g.design.id, u: g.u, theta: g.theta, depth: 0, scale: 1, tilt: 0, spin: 0 };
            s.commit({ k: 'orn.add', ornament: orn, design: known ? undefined : g.design });
            s.set({ selectedId: orn.id });
          }
          setGhost(null);
        } else if (s.hoverLevel != null) {
          const levels = s.doc.lights.levels.map((x, i) => (i === s.hoverLevel ? true : x));
          s.commit({ k: 'patch', key: 'lights', value: { ...s.doc.lights, levels } });
        }
        s.set({ drag: null, hoverLevel: null });
        setDragPos(null);
        return;
      }
      const m = moveRef.current;
      if (m) {
        moveRef.current = null;
        setMoving(false);
        if (m.moved) {
          const o = s.doc.ornaments.find((x) => x.id === m.id);
          if (o) {
            // persist the final position as one undoable step
            s.commit({ k: 'orn.update', id: o.id, patch: { u: o.u, theta: o.theta } }, { history: false });
            useEditor3D.setState((x) => ({ past: [...x.past, m.pre].slice(-80), future: [] }));
          }
        }
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [others]);

  const onOrnamentDown = (o: Ornament3D, e: PointerEvent) => {
    if (!canEdit || cameraMode !== 'orbit') return;
    setGiftId(null);
    st.set({ selectedId: o.id });
    moveRef.current = { id: o.id, pre: useEditor3D.getState().doc, x: e.clientX, y: e.clientY, moved: false };
    setMoving(true);
    if (mobile) setSheet('props');
  };

  // ------------------------------------------------------------ keyboard
  const doUndo = () => {
    if (st.undo()) needsPut.current = true;
  };
  const doRedo = () => {
    if (st.redo()) needsPut.current = true;
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')) return;
      const s = useEditor3D.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? doRedo() : doUndo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        doRedo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedId) {
        s.commit({ k: 'orn.remove', id: s.selectedId });
        s.set({ selectedId: null });
      } else if (e.key === 'Escape') {
        if (s.cameraMode === 'showcase' || s.uiHidden) {
          s.set({ cameraMode: 'orbit', uiHidden: false });
          if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        } else s.set({ selectedId: null });
        setGiftId(null);
      } else if (e.key.toLowerCase() === 'h' && !mod) s.set({ uiHidden: !s.uiHidden });
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  // ------------------------------------------------------------ camera modes
  const setMode = (m: CameraMode) => {
    st.set({ cameraMode: m, selectedId: null, uiHidden: m === 'showcase' });
    if (m === 'showcase') document.documentElement.requestFullscreen?.().catch(() => {});
  };
  useEffect(() => {
    const f = () => {
      if (!document.fullscreenElement && useEditor3D.getState().cameraMode === 'showcase') useEditor3D.getState().set({ cameraMode: 'orbit', uiHidden: false });
    };
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);

  const clearAllOrnaments = () => {
    if (!canEdit || !doc.ornaments.length) return;
    if (!confirm(t('clearOrnamentsConfirm'))) return;
    st.commit({ k: 'orn.clear' });
    st.set({ selectedId: null });
    toast(t('clearOrnamentsDone'), 'info');
  };

  const screenshot = async () => {
    const c = await sceneApi.capture({ width: Math.round(innerWidth * 2), height: Math.round(innerHeight * 2) });
    c.toBlob((b) => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `christmas-room-${Date.now()}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    }, 'image/png');
  };

  const createDesign = async (d: OrnamentDesign) => {
    // show it in the tray at once; the IndexedDB write can finish in the background
    setMyDesigns((l) => [d, ...l]);
    await idb.putDesign(d);
  };

  const exportAdapter: ExportAdapter = {
    still: (o) => sceneApi.capture(o),
    beginVideo: (o) => sceneApi.beginManual(o),
    frame: ({ path, t: tt, time }) => sceneApi.renderFrame({ path: path as VideoPath, t: tt, time }),
    endVideo: () => sceneApi.endManual(),
    paths: [
      { value: 'reference', label: t('referenceMode') },
      { value: 'dolly', label: opt('dolly') },
      { value: 'arc', label: opt('arc') },
      { value: 'orbit', label: opt('orbit') },
      { value: 'crane', label: opt('crane') },
      { value: 'gifts', label: t('gifts') },
    ],
  };

  const lightsOn = doc.lights.levels.filter(Boolean).length;
  const showUI = !uiHidden && cameraMode !== 'showcase';
  const selected = selectedId && doc.ornaments.some((o) => o.id === selectedId);
  const qualities: Quality[] = ['low', 'medium', 'high', 'ultra'];
  // reference mode: the video's tray is a bar under the room, so the 3D view ends at its top edge
  const barTray = cameraMode === 'orbit' && canEdit && !mobile && !enhanced;
  const headerRef = useRef<HTMLElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const [headerH, setHeaderH] = useState(0);
  const [dockH, setDockH] = useState(0);
  const [trayH, setTrayH] = useState(0);
  useEffect(() => {
    const hEl = headerRef.current;
    const dEl = dockRef.current;
    const tEl = trayRef.current;
    if (!showUI) {
      setHeaderH(0);
      setDockH(0);
      setTrayH(0);
      return;
    }
    const measure = () => {
      setHeaderH(hEl ? hEl.offsetHeight : 0);
      setDockH(dEl && cameraMode === 'orbit' && canEdit ? dEl.offsetHeight : 0);
      setTrayH(tEl && cameraMode === 'orbit' && canEdit ? tEl.offsetHeight : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (hEl) ro.observe(hEl);
    if (dEl) ro.observe(dEl);
    if (tEl) ro.observe(tEl);
    return () => ro.disconnect();
  }, [barTray, showUI, cameraMode, canEdit]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-night" data-testid="studio-3d">
      <div className="absolute inset-x-0 top-0" style={{ bottom: showUI && barTray ? trayH : 0 }}>
        {work && (
          <Scene3D
            doc={doc}
            quality={quality}
            cameraMode={cameraMode}
            closeFraming={showUI && barTray}
            selectedId={selectedId}
            hoverLevel={st.hoverLevel}
            ghost={ghost}
            interacting={moving || !!st.drag}
            onOrnamentDown={onOrnamentDown}
            onToggleLevel={(lvl) => {
              if (!canEdit || cameraMode !== 'orbit') return;
              const levels = doc.lights.levels.map((x, i) => (i === lvl ? false : x));
              st.commit({ k: 'patch', key: 'lights', value: { ...doc.lights, levels } });
            }}
            onBackground={() => {
              if (useEditor3D.getState().cameraMode === 'showcase') return;
              st.set({ selectedId: null });
              setGiftId(null);
            }}
            onGiftClick={(id) => {
              if (!canEdit || cameraMode !== 'orbit') return;
              st.set({ selectedId: null });
              setGiftId(id);
              if (mobile) setSheet('props');
            }}
          />
        )}
      </div>

      {/* floating drag preview */}
      {st.drag && dragPos && !ghost && (
        <div className="pointer-events-none fixed z-40 -translate-x-1/2 -translate-y-1/2 opacity-90" style={{ left: dragPos.x, top: dragPos.y }}>
          {st.drag.kind === 'design' ? <DesignThumb design={st.drag.design} size={72} /> : <LightStringIcon size={72} />}
        </div>
      )}

      {showUI && (
        <>
          {/* top bar */}
          <header ref={headerRef} className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-2 sm:p-3">
            <div className="pointer-events-auto flex min-w-0 items-center gap-2">
              <Link to="/" className="btn btn-icon shrink-0" aria-label={t('back')}>
                <Icon name="home" />
              </Link>
              <div className="badge-title max-w-[46vw] truncate" data-testid="work-title">
                {work?.title ?? 'Christmas Room'}
              </div>
              <span className="hidden rounded-full bg-paper/90 px-2 py-0.5 text-xs font-bold text-ink sm:inline" data-testid="save-state">
                {saveState === 'saved' ? t('saved') : t('saving')}
              </span>
              {peers.length > 1 && (
                <span className="chip !bg-pine !text-snow" title={peers.map((p) => p.name).join(', ')} data-testid="peers">
                  <Icon name="users" size={14} /> {peers.length}
                </span>
              )}
            </div>
            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
              <div className="hidden items-center gap-1 rounded-full border-2 border-ink bg-paper p-0.5 md:flex" role="radiogroup" aria-label="mode">
                {(['reference', 'enhanced'] as const).map((m) => (
                  <button key={m} role="radio" aria-checked={doc.mode === m} className={`rounded-full px-3 py-1 text-xs font-extrabold ${doc.mode === m ? 'bg-ink text-paper' : ''}`} onClick={() => canEdit && st.commit({ k: 'patch', key: 'mode', value: m })} data-testid={`mode-${m}`}>
                    {t(m === 'reference' ? 'referenceMode' : 'enhancedMode')}
                  </button>
                ))}
              </div>
              <button className="btn btn-icon" onClick={doUndo} disabled={!st.past.length} aria-label={t('undo')} data-testid="undo">
                <Icon name="undo" />
              </button>
              <button className="btn btn-icon" onClick={doRedo} disabled={!st.future.length} aria-label={t('redo')} data-testid="redo">
                <Icon name="redo" />
              </button>
              <select className="field !w-auto !py-1.5 text-xs" value={quality} aria-label={t('quality')} onChange={(e) => setSettings({ quality: e.target.value as Quality, qualityAuto: false })} data-testid="quality">
                {qualities.map((q) => (
                  <option key={q} value={q}>
                    {q[0].toUpperCase() + q.slice(1)}
                  </option>
                ))}
              </select>
              <button className="btn btn-icon" aria-label={t('autoCamera')} aria-pressed={cameraMode === 'auto'} onClick={() => setMode(cameraMode === 'auto' ? 'orbit' : 'auto')} data-testid="cam-auto">
                <Icon name="play" />
              </button>
              <button className="btn btn-icon" aria-label={t('photoMode')} aria-pressed={cameraMode === 'photo'} onClick={() => setMode(cameraMode === 'photo' ? 'orbit' : 'photo')} data-testid="cam-photo">
                <Icon name="camera" />
              </button>
              <button className="btn btn-icon" aria-label={t('fullscreen')} onClick={() => setMode('showcase')} data-testid="cam-showcase">
                <Icon name="expand" />
              </button>
              <button className="btn btn-icon" aria-label={t('export')} onClick={() => setExportOpen(true)} data-testid="open-export">
                <Icon name="download" />
              </button>
              {role === 'owner' && (
                <button className="btn btn-primary" onClick={() => setShareOpen(true)} data-testid="open-share">
                  <Icon name="share" /> <span className="hidden sm:inline">{t('share')}</span>
                </button>
              )}
              {work?.serverId && (
                <Link className="btn btn-icon" to={`/w/${work.serverId}`} aria-label={t('wishes')} data-testid="open-wishes">
                  <Icon name="message" />
                </Link>
              )}
              <div className="hidden lg:block">
                <LangSwitch />
              </div>
            </div>
          </header>

          {/* left scene panel (desktop, enhanced mode) */}
          {!mobile && enhanced && canEdit && cameraMode === 'orbit' && (
            <aside
              className="panel scroll-thin absolute left-3 z-10 hidden w-72 overflow-y-auto md:block"
              style={{ top: Math.max(72, headerH + 6), bottom: dockH > 0 ? dockH + 10 : 16 }}
              aria-label={t('properties')}
            >
              <ScenePanel />
            </aside>
          )}
          {/* right properties panel */}
          {!mobile && (selected || giftId) && cameraMode === 'orbit' && (
            <aside
              className="panel scroll-thin absolute right-3 z-10 hidden w-72 overflow-y-auto md:block"
              style={{
                top: Math.max(72, headerH + 6),
                maxHeight: `calc(100% - ${Math.max(72, headerH + 6) + (dockH > 0 ? dockH + 10 : 16)}px)`,
              }}
              aria-label={t('properties')}
            >
              {selected ? <OrnamentPanel onClose={() => st.set({ selectedId: null })} /> : giftId && <GiftPanel id={giftId} onClose={() => setGiftId(null)} />}
            </aside>
          )}

          {/* bottom: tray + hint */}
          {cameraMode === 'orbit' && canEdit && (
            <div ref={dockRef} className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 ${barTray ? 'pt-2' : 'p-2 sm:p-3'}`}>
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-paper/90 drop-shadow">
                <button className="btn !px-2.5 !py-1 text-xs" onClick={screenshot} data-testid="screenshot">
                  <Icon name="camera" size={14} /> {t('screenshotHint')}
                </button>
                <TreeRotateControl resetKey={localId} />
                <button
                  className="btn !px-2.5 !py-1 text-xs"
                  onClick={clearAllOrnaments}
                  disabled={!doc.ornaments.length}
                  data-testid="clear-ornaments"
                >
                  <Icon name="trash" size={14} /> {t('clearOrnaments')}
                </button>
                {(mobile || !enhanced) && (
                  <button className="btn !px-2.5 !py-1 text-xs" onClick={() => setSheet(sheet === 'scene' ? 'none' : 'scene')} data-testid="open-scene-sheet">
                    <Icon name="settings" size={14} /> {t('tools')}
                  </button>
                )}
              </div>
              <div ref={trayRef} className="flex w-full justify-center">
              <OrnamentTray
                items={trayItems}
                tab={tab}
                onTab={setTab}
                onDragStart={onDragStart}
                onRemove={removeTrayItem}
                onRestore={restoreTray}
                onCreate={createDesign}
                lightsOn={lightsOn}
                compact={mobile}
                variant={barTray ? 'bar' : 'panel'}
              />
              </div>
            </div>
          )}

          {/* photo mode controls */}
          {cameraMode === 'photo' && (
            <div className="absolute inset-x-0 bottom-6 z-20 flex justify-center gap-3">
              <button className="btn" onClick={() => canEdit && st.commit({ k: 'patch', key: 'post', value: { ...doc.post, dof: !doc.post.dof } })} aria-pressed={doc.post.dof}>
                {t('dof')}
              </button>
              <button className="btn btn-primary !rounded-full !px-6 !py-3" onClick={screenshot} aria-label={t('photoMode')} data-testid="shutter">
                <Icon name="camera" size={22} />
              </button>
              <button className="btn" onClick={() => setMode('orbit')}>
                {t('close')}
              </button>
            </div>
          )}
          {cameraMode === 'auto' && (
            <div className="absolute inset-x-0 bottom-6 z-20 flex justify-center">
              <button className="btn" onClick={() => setMode('orbit')} data-testid="stop-auto">
                <Icon name="pause" /> {t('pause')}
              </button>
            </div>
          )}
        </>
      )}

      {(uiHidden || cameraMode === 'showcase') && (
        <button className="absolute right-3 top-3 z-30 btn btn-ghost !bg-paper/70 opacity-40 hover:opacity-100" onClick={() => (setMode('orbit'), st.set({ uiHidden: false }), document.fullscreenElement && document.exitFullscreen().catch(() => {}))} data-testid="exit-showcase" aria-label={t('close')}>
          <Icon name="eye" />
        </button>
      )}

      {/* bottom sheet (mobile / reference mode tools) */}
      {sheet !== 'none' && showUI && (
        <div className="fixed inset-0 z-40 flex items-end bg-night/30 md:items-stretch md:justify-start md:bg-transparent" onMouseDown={(e) => e.target === e.currentTarget && setSheet('none')}>
          <div className="panel scroll-thin max-h-[72vh] w-full overflow-y-auto rounded-b-none md:m-3 md:mt-20 md:max-h-[calc(100%-12rem)] md:w-80 md:rounded-b-[14px]" role="dialog" aria-label={t('tools')} data-testid="bottom-sheet">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b-2 border-ink bg-paper px-3 py-2">
              <div className="mx-auto h-1.5 w-12 rounded-full bg-ink/30 md:hidden" />
              <button className="btn btn-icon btn-ghost absolute right-2" onClick={() => setSheet('none')} aria-label={t('close')}>
                <Icon name="close" />
              </button>
            </div>
            {sheet === 'props' && selected ? (
              <OrnamentPanel onClose={() => (st.set({ selectedId: null }), setSheet('none'))} />
            ) : sheet === 'props' && giftId ? (
              <GiftPanel id={giftId} onClose={() => (setGiftId(null), setSheet('none'))} />
            ) : (
              <>
                <div className="flex gap-1 px-3 pt-3 md:hidden">
                  {(['reference', 'enhanced'] as const).map((m) => (
                    <button key={m} className="chip" aria-pressed={doc.mode === m} onClick={() => st.commit({ k: 'patch', key: 'mode', value: m })}>
                      {t(m === 'reference' ? 'referenceMode' : 'enhancedMode')}
                    </button>
                  ))}
                </div>
                <ScenePanel />
              </>
            )}
          </div>
        </div>
      )}

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        work={work ? { ...work, doc } : null}
        thumbnail={thumbnailFromScene}
        onPublished={(w) => {
          setWork(w);
          st.set({ serverId: w.serverId, meta: w.meta });
        }}
      />
      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} adapter={exportAdapter} work={work ? { ...work, doc } : null} defaultTitle="christmas-room" onImported={(w) => (setExportOpen(false), nav(w.kind === '3d' ? `/studio/3d/${w.id}` : `/studio/2d/${w.id}`))} />
    </div>
  );
}
