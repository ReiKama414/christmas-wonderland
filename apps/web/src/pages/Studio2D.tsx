import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { defaultDoc2D, getAsset, isDoc3D, uid, type Doc2D, type GroupNode, type ImageNode, type Node2D, type StickerNode, type TextNode } from '@cw/shared';
import { useOpt, useT } from '../i18n';
import { api } from '../lib/api';
import { idb, type LocalWork } from '../lib/idb';
import { loadImage } from '../lib/compose';
import { ACCEPT, quickCutout } from '../lib/imageproc';
import { RealtimeClient, type Peer } from '../lib/realtime';
import { createLocalWork, saveLocal } from '../lib/works';
import { isMobile } from '../lib/device';
import { cloneNode, findNode, nodeBounds, useEditor2D } from '../store/editor2d';
import { Canvas2D, type Canvas2DHandle } from '../two/Canvas2D';
import { pathTransform, prepare2D, renderOutput, type Prepared2D } from '../two/render';
import { AssetLibrary, type AssetPick } from '../components/AssetLibrary';
import { ExportDialog, type ExportAdapter } from '../components/ExportDialog';
import { ImageEditor } from '../components/ImageEditor';
import { ShareDialog } from '../components/ShareDialog';
import { Icon, LangSwitch, Modal, toast } from '../components/ui';
import { CardPanel, EffectsPanel, LayersPanel, PropertiesPanel, ScenePanel2D, TextPanel, ThemePanel, TreePanel } from './studio2d/Panels2D';

const COMPACT = '(max-width: 1023px)';

type LeftTab = 'theme' | 'tree' | 'scene' | 'assets' | 'text' | 'upload' | 'effects' | 'card';
let clipboard: Node2D[] = [];

const baseNode = (name: string, x: number, y: number) => ({ id: uid('n_'), name, x, y, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, locked: false, hidden: false });

async function thumbnail2D(doc: Doc2D) {
  const p = await prepare2D(doc);
  return renderOutput(p, 1200, 630, 0.5).toDataURL('image/jpeg', 0.84);
}

export default function Studio2D() {
  const { localId } = useParams();
  const [search] = useSearchParams();
  const nav = useNavigate();
  const t = useT();
  const opt = useOpt();
  const st = useEditor2D();
  const { doc, selection, role, playing } = st;
  const [work, setWork] = useState<LocalWork | null>(null);
  const [left, setLeft] = useState<LeftTab>(search.get('tab') === 'assets' ? 'assets' : 'theme');
  const [right, setRight] = useState<'props' | 'layers'>('props');
  const [sheet, setSheet] = useState<'none' | 'left' | 'right'>('none');
  const [zoom, setZoom] = useState(1);
  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: string | null; src: string } | null>(null);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  // touch layout on phones and on anything narrower than a laptop (tablets would squeeze the canvas between both panels)
  const [mobile, setMobile] = useState(() => isMobile() || matchMedia(COMPACT).matches);
  useEffect(() => {
    const m = matchMedia(COMPACT);
    const f = () => setMobile(isMobile() || m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  const canvasRef = useRef<Canvas2DHandle>(null);
  const needsPut = useRef(false);
  const prepared = useRef<Prepared2D | null>(null);
  const canEdit = role === 'owner' || role === 'editor';

  // ------------------------------------------------------------ load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!localId) {
        const theme = search.get('theme') ?? 'pink-sweet';
        const w = await createLocalWork('2d', defaultDoc2D(theme), 'My Wish Tree');
        if (!cancelled) nav(`/studio/2d/${w.id}${location.search}`, { replace: true });
        return;
      }
      const w = await idb.getWork(localId);
      if (!w || isDoc3D(w.doc)) {
        toast(t('notFound'), 'error');
        nav('/studio/2d', { replace: true });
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
          /* offline: keep local copy */
        }
      }
      if (cancelled) return;
      setWork(loaded);
      st.load(loaded.doc as Doc2D);
      st.set({ role: r, meta: loaded.meta });
    })();
    return () => {
      cancelled = true;
    };
  }, [localId]);

  // ------------------------------------------------------------ realtime
  useEffect(() => {
    if (!work?.serverId || !(work.ownerToken || work.editKey)) return;
    const client = new RealtimeClient(
      work.serverId,
      { workToken: work.ownerToken, editKey: work.editKey },
      {
        onOp: (op) => useEditor2D.getState().remote(op),
        onDoc: (d) => !isDoc3D(d) && useEditor2D.getState().set({ doc: d }),
        onMeta: (meta) => useEditor2D.getState().set({ meta }),
        onPeers: setPeers,
        onHello: (h) => useEditor2D.getState().set({ role: h.role }),
      },
    );
    st.set({ sender: (op, tr) => client.send(op, tr) });
    return () => {
      client.close();
      useEditor2D.getState().set({ sender: null });
    };
  }, [work?.serverId, work?.editKey, work?.ownerToken]);

  // ------------------------------------------------------------ autosave
  useEffect(() => {
    if (!work) return;
    // show "saving" from the first change, not only after the debounce, so the badge never claims a stale save
    setSaveState('saving');
    const h = setTimeout(async () => {
      await saveLocal(work, { doc });
      if (needsPut.current && work.serverId && canEdit) {
        needsPut.current = false;
        await api.updateWork(work.serverId, { doc }, { workToken: work.ownerToken, editKey: work.editKey }).catch(() => {});
      }
      setSaveState('saved');
    }, 600);
    return () => clearTimeout(h);
  }, [doc]);

  // ------------------------------------------------------------ actions
  const add = (n: Node2D) => {
    st.commit({ k: 'node.upsert', node: n });
    st.set({ selection: [n.id] });
    if (mobile) setSheet('none');
  };
  const addAsset = (p: AssetPick, at?: { x: number; y: number }) => {
    if (p.kind === 'asset') {
      const a = getAsset(p.id);
      const w = 180;
      const h = w / (a?.aspect ?? p.aspect ?? 1);
      const c = at ?? { x: doc.width / 2 + (Math.random() - 0.5) * 200, y: doc.height * 0.5 + (Math.random() - 0.5) * 300 };
      add({ ...baseNode(a?.name.en ?? p.id, c.x - w / 2, c.y - h / 2), type: 'sticker', assetId: p.id, width: w, height: h } as StickerNode);
    } else addImage(p.src, p.name, at);
  };
  const addImage = async (src: string, name: string, at?: { x: number; y: number }) => {
    const img = await loadImage(src);
    const w = 320;
    const h = (w * (img.naturalHeight || 1)) / (img.naturalWidth || 1);
    const c = at ?? { x: doc.width / 2, y: doc.height / 2 };
    add({ ...baseNode(name, c.x - w / 2, c.y - h / 2), type: 'image', src, width: w, height: h } as ImageNode);
  };
  const selected = () => selection.map((id) => doc.nodes.find((n) => n.id === id)).filter(Boolean) as Node2D[];
  const del = () => {
    const ids = selection.filter((id) => doc.nodes.some((n) => n.id === id && !n.locked));
    st.commit(ids.map((id) => ({ k: 'node.remove' as const, id })));
    st.set({ selection: [] });
  };
  const copy = () => {
    clipboard = selected().map((n) => JSON.parse(JSON.stringify(n)));
  };
  const paste = () => {
    if (!clipboard.length) return;
    const nn = clipboard.map((n) => cloneNode(n));
    st.commit(nn.map((n) => ({ k: 'node.upsert' as const, node: n })));
    st.set({ selection: nn.map((n) => n.id) });
    clipboard = nn;
  };
  const duplicate = () => {
    const nn = selected().map((n) => cloneNode(n));
    st.commit(nn.map((n) => ({ k: 'node.upsert' as const, node: n })));
    st.set({ selection: nn.map((n) => n.id) });
  };
  const group = () => {
    const sel = selected();
    if (sel.length < 2) return;
    const bs = sel.map(nodeBounds);
    const gx = Math.min(...bs.map((b) => b.x)),
      gy = Math.min(...bs.map((b) => b.y));
    const idx = Math.min(...sel.map((n) => doc.nodes.indexOf(n)));
    const g: GroupNode = { ...baseNode('Group', gx, gy), type: 'group', children: sel.map((n) => ({ ...n, x: n.x - gx, y: n.y - gy })) };
    st.commit([...sel.map((n) => ({ k: 'node.remove' as const, id: n.id })), { k: 'node.upsert', node: g, index: idx }]);
    st.set({ selection: [g.id] });
  };
  const ungroup = () => {
    const g = selected().find((n) => n.type === 'group') as GroupNode | undefined;
    if (!g) return;
    const idx = doc.nodes.indexOf(g);
    const a = (g.rotation * Math.PI) / 180;
    const kids = g.children.map((c) => {
      const sx = c.x * g.scaleX,
        sy = c.y * g.scaleY;
      return { ...c, x: g.x + sx * Math.cos(a) - sy * Math.sin(a), y: g.y + sx * Math.sin(a) + sy * Math.cos(a), rotation: c.rotation + g.rotation, scaleX: c.scaleX * g.scaleX, scaleY: c.scaleY * g.scaleY, opacity: c.opacity * g.opacity };
    });
    st.commit([{ k: 'node.remove', id: g.id }, ...kids.map((k, i) => ({ k: 'node.upsert' as const, node: k, index: idx + i }))]);
    st.set({ selection: kids.map((k) => k.id) });
  };
  const flip = (axis: 'x' | 'y') => {
    st.commit(
      selected().map((n) => {
        const b = nodeBounds(n);
        const w = n.type === 'text' ? n.width : n.type === 'group' ? b.w / Math.abs(n.scaleX) : n.width;
        const h = n.type === 'text' ? n.fontSize * 1.2 : n.type === 'group' ? b.h / Math.abs(n.scaleY) : n.height;
        const a = (n.rotation * Math.PI) / 180;
        if (axis === 'x') return { k: 'node.upsert' as const, node: { ...n, scaleX: -n.scaleX, x: n.x + w * n.scaleX * Math.cos(a), y: n.y + w * n.scaleX * Math.sin(a) } };
        return { k: 'node.upsert' as const, node: { ...n, scaleY: -n.scaleY, x: n.x - h * n.scaleY * Math.sin(a), y: n.y + h * n.scaleY * Math.cos(a) } };
      }),
    );
  };
  const order = (dir: 'up' | 'down' | 'top' | 'bottom') => {
    const ids = doc.nodes.map((n) => n.id);
    const sel = new Set(selection);
    let next = ids;
    if (dir === 'top') next = [...ids.filter((i) => !sel.has(i)), ...ids.filter((i) => sel.has(i))];
    else if (dir === 'bottom') next = [...ids.filter((i) => sel.has(i)), ...ids.filter((i) => !sel.has(i))];
    else {
      next = [...ids];
      const step = dir === 'up' ? 1 : -1;
      const idxs = next.map((id, i) => (sel.has(id) ? i : -1)).filter((i) => i >= 0);
      (dir === 'up' ? idxs.reverse() : idxs).forEach((i) => {
        const j = i + step;
        if (j < 0 || j >= next.length || sel.has(next[j])) return;
        [next[i], next[j]] = [next[j], next[i]];
      });
    }
    st.commit({ k: 'nodes.order', ids: next });
  };
  const align = (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
    const sel = selected();
    if (!sel.length) return;
    const bs = sel.map(nodeBounds);
    const ref =
      sel.length === 1
        ? { x: 0, y: 0, w: doc.width, h: doc.height }
        : { x: Math.min(...bs.map((b) => b.x)), y: Math.min(...bs.map((b) => b.y)), w: Math.max(...bs.map((b) => b.x + b.w)) - Math.min(...bs.map((b) => b.x)), h: Math.max(...bs.map((b) => b.y + b.h)) - Math.min(...bs.map((b) => b.y)) };
    st.commit(
      sel.map((n, i) => {
        const b = bs[i];
        let dx = 0,
          dy = 0;
        if (mode === 'left') dx = ref.x - b.x;
        if (mode === 'center') dx = ref.x + ref.w / 2 - (b.x + b.w / 2);
        if (mode === 'right') dx = ref.x + ref.w - (b.x + b.w);
        if (mode === 'top') dy = ref.y - b.y;
        if (mode === 'middle') dy = ref.y + ref.h / 2 - (b.y + b.h / 2);
        if (mode === 'bottom') dy = ref.y + ref.h - (b.y + b.h);
        return { k: 'node.upsert' as const, node: { ...n, x: n.x + dx, y: n.y + dy } };
      }),
    );
  };
  const toggle = (key: 'locked' | 'hidden') => st.commit(selected().map((n) => ({ k: 'node.upsert' as const, node: { ...n, [key]: !n[key] } })));
  const doUndo = () => st.undo() && (needsPut.current = true);
  const doRedo = () => st.redo() && (needsPut.current = true);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z') (e.preventDefault(), e.shiftKey ? doRedo() : doUndo());
      else if (mod && key === 'y') (e.preventDefault(), doRedo());
      else if (mod && key === 'c') copy();
      else if (mod && key === 'v') paste();
      else if (mod && key === 'd') (e.preventDefault(), duplicate());
      else if (mod && key === 'g') (e.preventDefault(), e.shiftKey ? ungroup() : group());
      else if (key === 'delete' || key === 'backspace') del();
      else if (key === 'escape') st.set({ selection: [] });
      else if (key.startsWith('arrow') && selection.length) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        const dx = key === 'arrowleft' ? -d : key === 'arrowright' ? d : 0;
        const dy = key === 'arrowup' ? -d : key === 'arrowdown' ? d : 0;
        st.commit(selected().filter((n) => !n.locked).map((n) => ({ k: 'node.upsert' as const, node: { ...n, x: n.x + dx, y: n.y + dy } })));
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  // ------------------------------------------------------------ export adapter
  const exportAdapter: ExportAdapter = {
    still: async ({ width, height, transparent }) => renderOutput(await prepare2D(doc), width, height, 0.5, { transparent }),
    beginVideo: async () => {
      prepared.current = await prepare2D(doc);
    },
    frame: ({ path, t: tt, time }) => {
      const tf = pathTransform(path, tt);
      const p = prepared.current!;
      const c = exportSize.current;
      return renderOutput(p, c.w, c.h, time, tf);
    },
    endVideo: () => {
      prepared.current = null;
    },
    paths: [
      { value: 'still', label: t('none') },
      { value: 'zoom', label: opt('zoom') },
      { value: 'pullback', label: opt('pullback') },
      { value: 'pan', label: opt('pan') },
    ],
  };
  const exportSize = useRef({ w: 1080, h: 1350 });
  const adapter: ExportAdapter = {
    ...exportAdapter,
    beginVideo: async (o) => {
      exportSize.current = { w: o.width, h: o.height };
      await exportAdapter.beginVideo(o);
    },
  };

  const imageNode = editing?.id ? (findNode(doc.nodes, editing.id) as ImageNode | undefined) : undefined;
  const leftTabs: { id: LeftTab; icon: string; label: string }[] = [
    { id: 'theme', icon: 'sparkle', label: t('theme') },
    { id: 'tree', icon: 'tree', label: t('tree') },
    { id: 'scene', icon: 'image', label: t('scene') },
    { id: 'assets', icon: 'star', label: t('stickers') },
    { id: 'text', icon: 'text', label: t('text') },
    { id: 'upload', icon: 'upload', label: t('upload') },
    { id: 'effects', icon: 'light', label: t('effects') },
    { id: 'card', icon: 'message', label: t('card') },
  ];
  const leftContent = (
    <>
      {left === 'theme' && <ThemePanel />}
      {left === 'tree' && <TreePanel />}
      {left === 'scene' && <ScenePanel2D />}
      {left === 'assets' && <AssetLibrary onPick={(p) => addAsset(p)} themeId={doc.themeId} />}
      {left === 'text' && <TextPanel onAdd={add} />}
      {left === 'effects' && <EffectsPanel />}
      {left === 'card' && <CardPanel />}
      {left === 'upload' && (
        <div className="space-y-3 p-3">
          <label className="btn btn-primary w-full cursor-pointer justify-center">
            <Icon name="upload" /> {t('uploadPhoto')}
            <input
              type="file"
              accept={ACCEPT}
              className="hidden"
              data-testid="upload-2d"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const src = await quickCutout(f, false);
                  setEditing({ id: null, src });
                } catch (err) {
                  toast((err as Error).message, 'error');
                }
              }}
            />
          </label>
          <Link to="/workshop" className="btn w-full justify-center">
            <Icon name="wand" /> {t('workshop')}
          </Link>
          <MyDesigns onPick={(src, name) => addImage(src, name)} />
        </div>
      )}
    </>
  );
  const rightContent = (
    <>
      <div className="flex gap-1 border-b-2 border-ink/15 p-2">
        <button className="chip" aria-pressed={right === 'props'} onClick={() => setRight('props')}>
          {t('properties')}
        </button>
        <button className="chip" aria-pressed={right === 'layers'} onClick={() => setRight('layers')} data-testid="tab-layers">
          {t('layers')} ({doc.nodes.length})
        </button>
      </div>
      {right === 'props' ? <PropertiesPanel onEditImage={(id) => setEditing({ id, src: (findNode(doc.nodes, id) as ImageNode).src })} /> : <LayersPanel />}
    </>
  );

  const hasSel = selection.length > 0;
  const tb = (icon: string, label: string, fn: () => void, opts: { disabled?: boolean; testId?: string; pressed?: boolean } = {}) => (
    <button className="btn btn-icon btn-ghost shrink-0" onClick={fn} disabled={opts.disabled} aria-label={label} title={label} data-testid={opts.testId} aria-pressed={opts.pressed}>
      <Icon name={icon} />
    </button>
  );

  return (
    <div className="flex h-full flex-col bg-cream" data-testid="studio-2d">
      {/* top toolbar */}
      <header className="z-20 flex items-center gap-1 overflow-hidden border-b-2 border-ink bg-paper px-2 py-1.5">
        <Link to="/" className="btn btn-icon btn-ghost shrink-0" aria-label={t('back')}>
          <Icon name="home" />
        </Link>
        <input
          className="w-24 shrink rounded-md border-2 border-transparent bg-transparent px-1.5 py-1 font-display text-base hover:border-ink/20 focus:border-ink sm:w-32 sm:px-2 sm:text-lg lg:w-36"
          value={work?.title ?? ''}
          onChange={(e) => work && setWork({ ...work, title: e.target.value })}
          onBlur={() => work && saveLocal(work, { title: work.title })}
          aria-label={t('title')}
          data-testid="title-2d"
        />
        <span className="hidden shrink-0 whitespace-nowrap text-xs font-bold text-ink-soft lg:inline" data-testid="save-state">
          {saveState === 'saved' ? t('saved') : t('saving')}
        </span>
        {peers.length > 1 && (
          <span className="chip shrink-0 !bg-pine !text-snow" data-testid="peers">
            <Icon name="users" size={14} /> {peers.length}
          </span>
        )}
        <div className="mx-1 h-6 w-px shrink-0 bg-ink/20" />
        <div className="scroll-thin flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
          {tb('undo', t('undo'), doUndo, { disabled: !st.past.length, testId: 'undo' })}
          {tb('redo', t('redo'), doRedo, { disabled: !st.future.length, testId: 'redo' })}
          {tb('copy', t('copy'), copy, { disabled: !hasSel })}
          {tb('layers', t('paste'), paste, { testId: 'paste' })}
          {tb('plus', t('duplicate'), duplicate, { disabled: !hasSel, testId: 'duplicate' })}
          {tb('trash', t('delete'), del, { disabled: !hasSel, testId: 'delete' })}
          {tb('group', t('group'), group, { disabled: selection.length < 2, testId: 'group' })}
          {tb('menu', t('ungroup'), ungroup, { disabled: !selected().some((n) => n.type === 'group'), testId: 'ungroup' })}
          {tb('flip', t('flipH'), () => flip('x'), { disabled: !hasSel, testId: 'flip-h' })}
          <button className="btn btn-icon btn-ghost shrink-0" onClick={() => flip('y')} disabled={!hasSel} aria-label={t('flipV')} title={t('flipV')}>
            <Icon name="flip" className="rotate-90" />
          </button>
          {tb('chevronUp', t('bringForward'), () => order('up'), { disabled: !hasSel, testId: 'forward' })}
          {tb('chevronDown', t('sendBackward'), () => order('down'), { disabled: !hasSel, testId: 'backward' })}
          {tb('lock', t('lock'), () => toggle('locked'), { disabled: !hasSel, testId: 'lock' })}
          {tb('eyeOff', t('hide'), () => toggle('hidden'), { disabled: !hasSel })}
          <select className="field shrink-0 whitespace-nowrap !w-auto !py-1 text-xs" value="" onChange={(e) => e.target.value && align(e.target.value as 'left')} disabled={!hasSel} aria-label={t('align')} data-testid="align">
            <option value="">{t('align')}</option>
            <option value="left">{t('alignLeft')}</option>
            <option value="center">{t('alignCenter')}</option>
            <option value="right">{t('alignRight')}</option>
            <option value="top">{t('alignTop')}</option>
            <option value="middle">{t('alignMiddle')}</option>
            <option value="bottom">{t('alignBottom')}</option>
          </select>
          {tb('magnet', t('snap'), () => st.set({ snapping: !st.snapping }), { pressed: st.snapping, testId: 'snap' })}
        </div>
        <button className="btn btn-icon shrink-0" onClick={() => setExportOpen(true)} aria-label={t('export')} data-testid="open-export">
          <Icon name="download" />
        </button>
        {role === 'owner' && (
          <button className="btn btn-primary shrink-0" onClick={() => setShareOpen(true)} data-testid="open-share">
            <Icon name="share" /> <span className="hidden sm:inline">{t('share')}</span>
          </button>
        )}
        {work?.serverId && (
          <Link to={`/w/${work.serverId}`} className="btn btn-icon shrink-0" aria-label={t('wishes')} data-testid="open-wishes">
            <Icon name="message" />
          </Link>
        )}
        <div className="hidden shrink-0 xl:block">
          <LangSwitch />
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* left: categories + panel */}
        {!mobile && (
          <aside className="flex w-[22rem] shrink-0 border-r-2 border-ink bg-paper" aria-label={t('assets')}>
            <nav className="flex w-16 flex-col gap-1 border-r-2 border-ink/15 p-1.5">
              {leftTabs.map((x) => (
                <button key={x.id} className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-extrabold ${left === x.id ? 'bg-ink text-paper' : 'hover:bg-ink/10'}`} onClick={() => setLeft(x.id)} data-testid={`left-${x.id}`}>
                  <Icon name={x.icon} size={18} />
                  {x.label}
                </button>
              ))}
            </nav>
            <div className="scroll-thin min-w-0 flex-1 overflow-y-auto">{leftContent}</div>
          </aside>
        )}

        {/* center canvas */}
        <main className="relative min-w-0 flex-1 bg-[#e8dfcc] paper-grain">
          <Canvas2D
            ref={canvasRef}
            doc={doc}
            editable={canEdit}
            selection={selection}
            playing={playing}
            snapping={st.snapping}
            zoom={zoom}
            onSelect={(ids, additive) => st.set({ selection: additive ? [...new Set([...selection.filter((x) => !ids.includes(x)), ...ids.filter((x) => !selection.includes(x))])] : ids })}
            onNodeChange={(n) => st.commit({ k: 'node.upsert', node: n })}
            onTreeMove={(x, y) => st.commit({ k: 'patch', key: 'tree', value: { ...doc.tree, x, y } })}
            onDropAsset={(p, d) => (d.assetId ? addAsset({ kind: 'asset', id: d.assetId, aspect: 1 }, p) : d.custom && addImage(d.custom, 'image', p))}
          />
        </main>

        {!mobile && (
          <aside className="scroll-thin w-72 shrink-0 overflow-y-auto border-l-2 border-ink bg-paper" aria-label={t('properties')}>
            {rightContent}
          </aside>
        )}
      </div>

      {/* bottom: animation / timeline control */}
      <footer className="z-20 flex flex-wrap items-center gap-x-2 gap-y-1 border-t-2 border-ink bg-paper px-2 py-1.5">
        <button className="btn btn-icon shrink-0" onClick={() => st.set({ playing: !playing })} aria-label={playing ? t('pause') : t('play')} data-testid="play-toggle">
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        <span className="hidden shrink-0 whitespace-nowrap text-xs font-bold sm:inline">{t('timeline')}</span>
        <label className="flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-bold">
          {t('lights')}
          <input type="range" className="range w-14 sm:w-28" min={0} max={3} step={0.1} value={doc.lights.speed} onChange={(e) => st.commit({ k: 'patch', key: 'lights', value: { ...doc.lights, speed: Number(e.target.value) } })} />
        </label>
        <label className="flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-bold">
          {t('snow')}
          <input type="range" className="range w-14 sm:w-28" min={0.1} max={3} step={0.1} value={doc.snow.speed} onChange={(e) => st.commit({ k: 'patch', key: 'snow', value: { ...doc.snow, speed: Number(e.target.value) } })} />
        </label>
        <span className="flex-1" />
        <div className="flex shrink-0 items-center gap-0.5">
          <button className="btn btn-icon btn-ghost shrink-0" onClick={() => setZoom(Math.max(0.4, zoom - 0.15))} aria-label="zoom out">
            −
          </button>
          <button className="btn btn-ghost shrink-0 !px-2 text-xs" onClick={() => setZoom(1)} aria-label={t('zoomFit')}>
            {Math.round(zoom * 100)}%
          </button>
          <button className="btn btn-icon btn-ghost shrink-0" onClick={() => setZoom(Math.min(3, zoom + 0.15))} aria-label="zoom in">
            +
          </button>
        </div>
      </footer>

      {/* mobile touch toolbar + bottom sheets */}
      {mobile && (
        <nav className="z-30 grid grid-cols-5 border-t-2 border-ink bg-paper" aria-label={t('tools')} data-testid="touch-toolbar">
          {(['theme', 'assets', 'text', 'upload'] as LeftTab[]).map((id) => {
            const x = leftTabs.find((l) => l.id === id)!;
            return (
              <button key={id} className="flex flex-col items-center py-2 text-[10px] font-extrabold" onClick={() => (setLeft(id), setSheet('left'))} data-testid={`touch-${id}`}>
                <Icon name={x.icon} />
                {x.label}
              </button>
            );
          })}
          <button className="flex flex-col items-center py-2 text-[10px] font-extrabold" onClick={() => setSheet('right')} data-testid="touch-props">
            <Icon name="settings" />
            {t('properties')}
          </button>
        </nav>
      )}
      {mobile && sheet !== 'none' && (
        <div className="fixed inset-0 z-40 flex items-end bg-night/30" onMouseDown={(e) => e.target === e.currentTarget && setSheet('none')}>
          <div className="panel flex max-h-[70vh] w-full flex-col rounded-b-none" role="dialog" data-testid="bottom-sheet">
            <div className="flex items-center justify-between border-b-2 border-ink px-3 py-1.5">
              <div className="scroll-thin flex gap-1 overflow-x-auto">
                {sheet === 'left' &&
                  leftTabs.map((x) => (
                    <button key={x.id} className="chip shrink-0" aria-pressed={left === x.id} onClick={() => setLeft(x.id)}>
                      {x.label}
                    </button>
                  ))}
              </div>
              <button className="btn btn-icon btn-ghost" onClick={() => setSheet('none')} aria-label={t('close')}>
                <Icon name="close" />
              </button>
            </div>
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">{sheet === 'left' ? leftContent : rightContent}</div>
          </div>
        </div>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={t('editImage')} wide>
        {editing && (
          <ImageEditor
            source={editing.src}
            onCancel={() => setEditing(null)}
            onDone={async ({ dataUrl }) => {
              if (editing.id && imageNode) {
                const img = await loadImage(dataUrl);
                const w = imageNode.width;
                st.commit({ k: 'node.upsert', node: { ...imageNode, src: dataUrl, height: (w * img.naturalHeight) / img.naturalWidth } });
              } else {
                await addImage(dataUrl, 'photo');
                await idb.putAsset({ id: uid('ca_'), name: 'photo', dataUrl, createdAt: new Date().toISOString() });
              }
              setEditing(null);
            }}
          />
        )}
      </Modal>
      <ShareDialog open={shareOpen} onClose={() => setShareOpen(false)} work={work ? { ...work, doc } : null} thumbnail={() => thumbnail2D(doc)} onPublished={(w) => (setWork(w), st.set({ meta: w.meta }))} />
      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} adapter={adapter} work={work ? { ...work, doc } : null} defaultTitle="wish-tree" onImported={(w) => (setExportOpen(false), nav(w.kind === '2d' ? `/studio/2d/${w.id}` : `/studio/3d/${w.id}`))} />
    </div>
  );
}

function MyDesigns({ onPick }: { onPick: (src: string, name: string) => void }) {
  const t = useT();
  const [list, setList] = useState<{ id: string; name: string; src: string }[]>([]);
  useEffect(() => {
    (async () => {
      const { ornamentThumb } = await import('../lib/compose');
      const ds = await idb.listDesigns();
      setList(await Promise.all(ds.map(async (d) => ({ id: d.id, name: d.name, src: await ornamentThumb(d, 320) }))));
    })();
  }, []);
  if (!list.length) return null;
  return (
    <div>
      <h3 className="section-title mb-2">{t('myOrnaments')}</h3>
      <div className="grid grid-cols-3 gap-2">
        {list.map((d) => (
          <button key={d.id} className="tray-slot" onClick={() => onPick(d.src, d.name)} aria-label={d.name}>
            <img src={d.src} alt="" className="h-14 w-14 object-contain" />
          </button>
        ))}
      </div>
    </div>
  );
}

export type { TextNode };
