import { useState } from 'react';
import { THEMES_2D, defaultDoc2D, uid, type Doc2D, type Node2D, type TextNode } from '@cw/shared';
import { pickL3, useT } from '../../i18n';
import { useSettings } from '../../store/settings';
import { findNode, useEditor2D } from '../../store/editor2d';
import { svgDataUrl } from '../../lib/compose';
import { SCENE_STYLES, TREE_STYLES, sceneSvg, treeSvg } from '../../two/painters';
import { ColorRow, Icon, Section, Segmented, Slider, Toggle } from '../../components/ui';

import { FONTS, fontName } from '../../lib/fonts';

function usePatch() {
  const doc = useEditor2D((s) => s.doc);
  const commit = useEditor2D((s) => s.commit);
  return <K extends 'tree' | 'background' | 'lights' | 'snow' | 'card'>(key: K, p: Partial<Doc2D[K]>) => commit({ k: 'patch', key, value: { ...doc[key], ...p } });
}

export function ThemePanel() {
  const t = useT();
  const locale = useSettings((s) => s.locale);
  const doc = useEditor2D((s) => s.doc);
  const commit = useEditor2D((s) => s.commit);
  return (
    <div className="grid grid-cols-2 gap-2 p-3" data-testid="theme-panel">
      {THEMES_2D.map((th) => {
        const d = defaultDoc2D(th.id);
        return (
          <button
            key={th.id}
            className={`overflow-hidden rounded-xl border-2 text-left ${doc.themeId === th.id ? 'border-cranberry ring-2 ring-brass' : 'border-ink'}`}
            aria-pressed={doc.themeId === th.id}
            data-testid={`theme-${th.id}`}
            onClick={() => {
              const n = defaultDoc2D(th.id);
              commit([
                { k: 'patch', key: 'themeId', value: th.id },
                { k: 'patch', key: 'tree', value: { ...doc.tree, style: n.tree.style, colorA: n.tree.colorA, colorB: n.tree.colorB } },
                { k: 'patch', key: 'background', value: n.background },
                { k: 'patch', key: 'lights', value: { ...doc.lights, colors: n.lights.colors } },
                { k: 'patch', key: 'card', value: { ...doc.card, font: n.card.font } },
              ]);
            }}
          >
            <div className="relative aspect-[4/5]">
              <img src={svgDataUrl(sceneSvg(d.background, th.id, 216, 270))} alt="" className="absolute inset-0 h-full w-full" />
              <img src={svgDataUrl(treeSvg(d.tree, th.id, 600, 760))} alt="" className="absolute bottom-[10%] left-1/2 h-[72%] -translate-x-1/2" />
            </div>
            <div className="truncate border-t-2 border-ink bg-paper px-2 py-1 text-xs font-extrabold" style={{ fontFamily: th.font }}>
              {pickL3(locale, th.name)}
            </div>
          </button>
        );
      })}
      <p className="col-span-2 text-[11px] text-ink-soft">{t('theme')}: 12</p>
    </div>
  );
}

export function TreePanel() {
  const t = useT();
  const doc = useEditor2D((s) => s.doc);
  const patch = usePatch();
  const tree = doc.tree;
  return (
    <div className="px-3" data-testid="tree-panel">
      <Section title={t('tree')}>
        <Toggle label={t('show')} checked={tree.show} onChange={(v) => patch('tree', { show: v })} />
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {TREE_STYLES.map((st) => (
            <button key={st} className={`rounded-lg border-2 bg-cream p-1 ${tree.style === st ? 'border-cranberry' : 'border-ink/30'}`} onClick={() => patch('tree', { style: st })} aria-pressed={tree.style === st} title={st} data-testid={`tree-style-${st}`}>
              <img src={svgDataUrl(treeSvg({ ...tree, style: st }, doc.themeId, 600, 760))} alt={st} className="aspect-[600/760] w-full" />
            </button>
          ))}
        </div>
      </Section>
      <Section title={t('properties')}>
        <div className="space-y-2">
          <Slider label={t('size')} value={tree.scale} min={0.5} max={1.5} onChange={(v) => patch('tree', { scale: v })} testId="tree2d-scale" />
          <Slider label={t('width')} value={tree.width} min={0.5} max={1.5} onChange={(v) => patch('tree', { width: v })} />
          <Slider label={t('tiers')} value={tree.tiers} min={2} max={7} step={1} onChange={(v) => patch('tree', { tiers: v })} testId="tree2d-tiers" />
          <Slider label="X" value={tree.x} min={0.1} max={0.9} onChange={(v) => patch('tree', { x: v })} />
          <Slider label="Y" value={tree.y} min={0.5} max={1} onChange={(v) => patch('tree', { y: v })} />
          <ColorRow label={t('baseColor')} value={tree.colorA} onChange={(v) => patch('tree', { colorA: v })} />
          <ColorRow label={t('accentColor')} value={tree.colorB} onChange={(v) => patch('tree', { colorB: v })} />
        </div>
      </Section>
    </div>
  );
}

export function ScenePanel2D() {
  const t = useT();
  const doc = useEditor2D((s) => s.doc);
  const patch = usePatch();
  const commit = useEditor2D((s) => s.commit);
  const bg = doc.background;
  return (
    <div className="px-3" data-testid="scene2d-panel">
      <Section title={t('scene')}>
        <div className="grid grid-cols-3 gap-1.5">
          {SCENE_STYLES.map((sc) => (
            <button key={sc} className={`overflow-hidden rounded-lg border-2 ${bg.scene === sc ? 'border-cranberry' : 'border-ink/30'}`} onClick={() => patch('background', { scene: sc })} aria-pressed={bg.scene === sc} title={sc}>
              <img src={svgDataUrl(sceneSvg({ ...bg, scene: sc }, doc.themeId, 120, 150))} alt={sc} className="aspect-[4/5] w-full" />
            </button>
          ))}
        </div>
      </Section>
      <Section title={t('sky')}>
        <ColorRow label={t('sky')} value={bg.sky} onChange={(v) => patch('background', { sky: v })} swatches={['#fde4ec', '#f4ecdc', '#2f6f73', '#1d1b4a', '#120d14', '#1a1c3a', '#cfe3d4', '#f5e9d6', '#9fc4e6', '#f6f4ef', '#ffeaf2', '#0b1430']} />
        <div className="mt-2">
          <ColorRow label={t('ground')} value={bg.ground} onChange={(v) => patch('background', { ground: v })} />
        </div>
        <div className="mt-2">
          <Toggle label={t('snowGround')} checked={bg.snowGround} onChange={(v) => patch('background', { snowGround: v })} />
        </div>
      </Section>
      <Section title={t('size')}>
        <Segmented
          value={`${doc.width}x${doc.height}`}
          options={[
            { value: '1080x1350', label: '4:5' },
            { value: '1080x1080', label: '1:1' },
            { value: '1080x1920', label: '9:16' },
            { value: '1920x1080', label: '16:9' },
          ]}
          onChange={(v) => {
            const [w, h] = v.split('x').map(Number);
            commit([
              { k: 'patch', key: 'width', value: w },
              { k: 'patch', key: 'height', value: h },
            ]);
          }}
        />
      </Section>
    </div>
  );
}

export function EffectsPanel() {
  const t = useT();
  const doc = useEditor2D((s) => s.doc);
  const patch = usePatch();
  return (
    <div className="px-3" data-testid="effects-panel">
      <Section title={t('lights')}>
        <Toggle label={t('lights')} checked={doc.lights.enabled} onChange={(v) => patch('lights', { enabled: v })} testId="lights2d-toggle" />
        <Slider label={t('density')} value={doc.lights.count} min={8} max={90} step={1} onChange={(v) => patch('lights', { count: v })} />
        <Slider label={t('speed')} value={doc.lights.speed} min={0} max={3} onChange={(v) => patch('lights', { speed: v })} />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {doc.lights.colors.map((c, i) => (
            <input key={i} type="color" value={c} aria-label={`${t('color')} ${i + 1}`} className="h-8 w-9 rounded border-2 border-ink" onChange={(e) => patch('lights', { colors: doc.lights.colors.map((x, j) => (j === i ? e.target.value : x)) })} />
          ))}
          <button className="btn btn-icon" aria-label="+" onClick={() => patch('lights', { colors: [...doc.lights.colors, '#ffe9a0'].slice(0, 6) })}>
            <Icon name="plus" />
          </button>
          {doc.lights.colors.length > 1 && (
            <button className="btn btn-icon" aria-label={t('delete')} onClick={() => patch('lights', { colors: doc.lights.colors.slice(0, -1) })}>
              <Icon name="trash" />
            </button>
          )}
        </div>
      </Section>
      <Section title={t('snow')}>
        <Toggle label={t('snow')} checked={doc.snow.enabled} onChange={(v) => patch('snow', { enabled: v })} testId="snow2d-toggle" />
        <Slider label={t('density')} value={doc.snow.density} min={0} max={1} onChange={(v) => patch('snow', { density: v })} />
        <Slider label={t('speed')} value={doc.snow.speed} min={0.1} max={3} onChange={(v) => patch('snow', { speed: v })} />
      </Section>
    </div>
  );
}

export function CardPanel() {
  const t = useT();
  const doc = useEditor2D((s) => s.doc);
  const patch = usePatch();
  const c = doc.card;
  return (
    <div className="space-y-3 p-3" data-testid="card-panel">
      <Toggle label={t('enableCard')} checked={c.enabled} onChange={(v) => patch('card', { enabled: v })} testId="card-toggle" />
      <label className="block">
        <span className="label">{t('title')}</span>
        <input className="field" value={c.title} onChange={(e) => patch('card', { title: e.target.value })} data-testid="card-title" />
      </label>
      <label className="block">
        <span className="label">{t('message')}</span>
        <textarea className="field" rows={3} value={c.message} onChange={(e) => patch('card', { message: e.target.value })} />
      </label>
      <label className="block">
        <span className="label">{t('signature')}</span>
        <input className="field" value={c.signature} onChange={(e) => patch('card', { signature: e.target.value })} />
      </label>
      <label className="block">
        <span className="label">{t('font')}</span>
        <select className="field" value={fontName(c.font)} onChange={(e) => patch('card', { font: e.target.value })}>
          {FONTS.map((f) => (
            <option key={f} style={{ fontFamily: f }}>
              {f}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function TextPanel({ onAdd }: { onAdd: (n: TextNode) => void }) {
  const t = useT();
  const doc = useEditor2D((s) => s.doc);
  const [text, setText] = useState('Merry Christmas');
  const [font, setFont] = useState(FONTS[0]);
  const presets = [
    { text: 'Merry Christmas', font: 'Fredoka', size: 96, fill: '#b3202a', stroke: '#ffffff', sw: 4 },
    { text: '聖誕快樂', font: 'Zen Maru Gothic', size: 88, fill: '#1f4d3a', stroke: '#ffffff', sw: 3 },
    { text: 'メリークリスマス', font: 'Zen Maru Gothic', size: 72, fill: '#2a1c14', stroke: '#f2d58a', sw: 3 },
    { text: 'HO HO HO', font: 'Press Start 2P', size: 54, fill: '#ffcc00', stroke: '#0d0d1a', sw: 4 },
    { text: 'Season’s Greetings', font: 'Nunito', size: 64, fill: '#d9a441', stroke: '#2a1c14', sw: 2 },
    { text: 'let it snow', font: 'Caveat', size: 90, fill: '#2b5daa', stroke: '#ffffff', sw: 0 },
  ];
  const make = (p: { text: string; font: string; size: number; fill: string; stroke: string; sw: number }): TextNode => ({
    id: uid('n_'),
    type: 'text',
    name: p.text.slice(0, 20),
    text: p.text,
    fontFamily: p.font,
    fontSize: p.size,
    fill: p.fill,
    stroke: p.stroke,
    strokeWidth: p.sw,
    align: 'center',
    width: Math.min(doc.width * 0.9, Math.max(200, p.text.length * p.size * 0.62)),
    x: doc.width * 0.5 - Math.min(doc.width * 0.9, Math.max(200, p.text.length * p.size * 0.62)) / 2,
    y: doc.height * 0.08,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    hidden: false,
  });
  return (
    <div className="space-y-3 p-3" data-testid="text-panel">
      <textarea className="field" rows={2} value={text} onChange={(e) => setText(e.target.value)} data-testid="text-input" />
      <select className="field" value={font} onChange={(e) => setFont(e.target.value)} aria-label={t('font')}>
        {FONTS.map((f) => (
          <option key={f} style={{ fontFamily: f }}>
            {f}
          </option>
        ))}
      </select>
      <button className="btn btn-primary w-full justify-center" onClick={() => onAdd(make({ text, font, size: 80, fill: '#2a1c14', stroke: '#ffffff', sw: 3 }))} data-testid="add-text">
        <Icon name="text" /> {t('addText')}
      </button>
      <div className="grid gap-2">
        {presets.map((p) => (
          <button key={p.text} className="rounded-xl border-2 border-ink bg-cream px-2 py-2 text-center" style={{ fontFamily: p.font, color: p.fill, fontSize: 20, WebkitTextStroke: p.sw ? `0.6px ${p.stroke}` : undefined }} onClick={() => onAdd(make(p))}>
            {p.text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PropertiesPanel({ onEditImage }: { onEditImage: (id: string) => void }) {
  const t = useT();
  const doc = useEditor2D((s) => s.doc);
  const selection = useEditor2D((s) => s.selection);
  const commit = useEditor2D((s) => s.commit);
  const n = selection.length === 1 ? findNode(doc.nodes, selection[0]) : undefined;
  if (!n) return <p className="p-3 text-sm text-ink-soft">{selection.length > 1 ? `${selection.length} ×` : t('nothingSelected')}</p>;
  const upd = (p: Partial<Node2D>) => commit({ k: 'node.upsert', node: { ...n, ...p } as Node2D });
  return (
    <div className="space-y-2 p-3" data-testid="node-properties">
      <input className="field" value={n.name} onChange={(e) => upd({ name: e.target.value })} aria-label={t('name')} />
      <div className="grid grid-cols-2 gap-2">
        <label>
          <span className="label">X</span>
          <input type="number" className="field" value={Math.round(n.x)} onChange={(e) => upd({ x: Number(e.target.value) })} />
        </label>
        <label>
          <span className="label">Y</span>
          <input type="number" className="field" value={Math.round(n.y)} onChange={(e) => upd({ y: Number(e.target.value) })} />
        </label>
      </div>
      <Slider label={t('rotation')} value={n.rotation} min={-180} max={180} step={1} onChange={(v) => upd({ rotation: v })} format={(v) => `${Math.round(v)}°`} testId="node-rotation" />
      <Slider label={t('scale')} value={Math.abs(n.scaleX)} min={0.1} max={4} onChange={(v) => upd({ scaleX: Math.sign(n.scaleX || 1) * v, scaleY: Math.sign(n.scaleY || 1) * v })} testId="node-scale" />
      <Slider label={t('opacity')} value={n.opacity} min={0.05} max={1} onChange={(v) => upd({ opacity: v })} />
      {n.type === 'text' && (
        <>
          <textarea className="field" rows={2} value={n.text} onChange={(e) => upd({ text: e.target.value } as Partial<TextNode>)} data-testid="node-text" />
          <select className="field" data-testid="node-font" value={fontName(n.fontFamily)} onChange={(e) => upd({ fontFamily: e.target.value } as Partial<TextNode>)} aria-label={t('font')}>
            {FONTS.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <Slider label={t('fontSize')} value={n.fontSize} min={12} max={240} step={1} onChange={(v) => upd({ fontSize: v } as Partial<TextNode>)} />
          <Slider label={t('width')} value={n.width} min={60} max={doc.width} step={1} onChange={(v) => upd({ width: v } as Partial<TextNode>)} />
          <ColorRow label={t('color')} value={n.fill} onChange={(v) => upd({ fill: v } as Partial<TextNode>)} />
          <Slider label={t('stroke')} value={n.strokeWidth} min={0} max={12} step={0.5} onChange={(v) => upd({ strokeWidth: v } as Partial<TextNode>)} />
          <ColorRow label={t('stroke')} value={n.stroke} onChange={(v) => upd({ stroke: v } as Partial<TextNode>)} />
          <Segmented value={n.align} options={[{ value: 'left', label: '⟸' }, { value: 'center', label: '≡' }, { value: 'right', label: '⟹' }]} onChange={(v) => upd({ align: v } as Partial<TextNode>)} />
        </>
      )}
      {n.type === 'image' && (
        <button className="btn w-full justify-center" onClick={() => onEditImage(n.id)} data-testid="edit-image">
          <Icon name="crop" /> {t('editImage')}
        </button>
      )}
    </div>
  );
}

export function LayersPanel() {
  const t = useT();
  const doc = useEditor2D((s) => s.doc);
  const selection = useEditor2D((s) => s.selection);
  const set = useEditor2D((s) => s.set);
  const commit = useEditor2D((s) => s.commit);
  const list = [...doc.nodes].reverse();
  return (
    <ul className="space-y-1 p-3" data-testid="layers-panel">
      {list.map((n) => (
        <li key={n.id} className={`flex items-center gap-1 rounded-lg border-2 px-2 py-1 text-xs font-bold ${selection.includes(n.id) ? 'border-cranberry bg-cream' : 'border-transparent hover:border-ink/20'}`}>
          <button className="min-w-0 flex-1 truncate text-left" onClick={(e) => set({ selection: e.shiftKey ? [...selection, n.id] : [n.id] })} data-testid="layer-item">
            <span className="mr-1 opacity-60">{n.type === 'text' ? 'T' : n.type === 'group' ? '▣' : '◼'}</span>
            {n.name || n.type}
          </button>
          <button className="btn btn-icon btn-ghost !h-6 !w-6" aria-label={n.hidden ? t('show') : t('hide')} onClick={() => commit({ k: 'node.upsert', node: { ...n, hidden: !n.hidden } })} data-testid="layer-hide">
            <Icon name={n.hidden ? 'eyeOff' : 'eye'} size={14} />
          </button>
          <button className="btn btn-icon btn-ghost !h-6 !w-6" aria-label={n.locked ? t('unlock') : t('lock')} onClick={() => commit({ k: 'node.upsert', node: { ...n, locked: !n.locked } })} data-testid="layer-lock">
            <Icon name={n.locked ? 'lock' : 'unlock'} size={14} />
          </button>
        </li>
      ))}
      {!list.length && <li className="text-xs text-ink-soft">{t('nothingSelected')}</li>}
    </ul>
  );
}
