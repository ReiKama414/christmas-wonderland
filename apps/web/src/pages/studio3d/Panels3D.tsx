import { ORNAMENT_TYPES, SCENE_PRESETS_3D, uid, type Doc3D, type Gift3D, type OrnamentMaterial, type OrnamentType } from '@cw/shared';
import { pickL3, useOpt, useT } from '../../i18n';
import { useEditor3D } from '../../store/editor3d';
import { useSettings } from '../../store/settings';
import { ColorRow, Icon, Section, Segmented, Slider, Toggle } from '../../components/ui';
import { DesignThumb } from '../../components/OrnamentTray';

const MATERIALS: OrnamentMaterial[] = ['glossy', 'matte', 'metal', 'glass', 'wood', 'acrylic', 'felt', 'paper'];

export function ScenePanel() {
  const t = useT();
  const opt = useOpt();
  const locale = useSettings((s) => s.locale);
  const doc = useEditor3D((s) => s.doc);
  const commit = useEditor3D((s) => s.commit);
  const patch = <K extends 'room' | 'tree' | 'lights' | 'post'>(key: K, p: Partial<Doc3D[K]>) => commit({ k: 'patch', key, value: { ...doc[key], ...p } });
  const { room, tree, lights, post } = doc;
  return (
    <div className="px-3" data-testid="scene-panel">
      <Section title={t('presets')}>
        <div className="grid grid-cols-2 gap-1.5">
          {SCENE_PRESETS_3D.map((p) => (
            <button
              key={p.id}
              className="chip justify-center"
              data-testid={`preset-${p.id}`}
              onClick={() => {
                const next = p.apply(doc);
                (['mode', 'room', 'tree', 'lights', 'post'] as const).forEach((k) => {
                  if (JSON.stringify(next[k]) !== JSON.stringify(doc[k])) commit({ k: 'patch', key: k, value: next[k] });
                });
              }}
            >
              {pickL3(locale, p.name)}
            </button>
          ))}
        </div>
      </Section>
      <Section title={t('dayNight')}>
        <Segmented
          value={room.timeOfDay}
          options={[
            { value: 'night', label: t('night') },
            { value: 'dusk', label: t('dusk') },
            { value: 'day', label: t('day') },
          ]}
          onChange={(v) => patch('room', { timeOfDay: v })}
        />
        <div className="mt-2">
          <Toggle label={t('snowOutside')} checked={room.snowOutside} onChange={(v) => patch('room', { snowOutside: v })} />
        </div>
      </Section>
      <Section title={t('tree')}>
        <div className="space-y-2">
          <Slider label={t('height')} value={tree.height} min={2.2} max={3.5} onChange={(v) => patch('tree', { height: v })} format={(v) => `${v.toFixed(2)} m`} testId="tree-height" />
          <Slider label={t('radius')} value={tree.radius} min={0.85} max={1.55} onChange={(v) => patch('tree', { radius: v })} format={(v) => `${v.toFixed(2)} m`} />
          <Slider label={t('density')} value={tree.density} min={0.4} max={1.6} onChange={(v) => patch('tree', { density: v })} testId="tree-density" />
          <Slider label={t('tiers')} value={tree.tiers} min={6} max={13} step={1} onChange={(v) => patch('tree', { tiers: v })} />
          <Slider label={t('frost')} value={tree.frost} min={0} max={1} onChange={(v) => patch('tree', { frost: v })} />
          <ColorRow label={t('needleColor')} value={tree.needleColor} onChange={(v) => patch('tree', { needleColor: v })} swatches={['#3F6A2C', '#2E5A3E', '#1E4A33', '#4F7A3A', '#6E8F7A', '#B8C9C0', '#F2F2EE', '#E77FA6', '#25232A']} />
          <ColorRow label={t('skirt')} value={tree.skirtColor} onChange={(v) => patch('tree', { skirtColor: v })} />
          <Segmented
            label={t('topper')}
            value={tree.topper}
            options={[
              { value: 'star', label: '★' },
              { value: 'none', label: t('none') },
              ...(Object.keys(doc.designs).length ? [{ value: 'design' as const, label: t('myOrnaments') }] : []),
            ]}
            onChange={(v) => patch('tree', { topper: v, topperDesignId: v === 'design' ? (tree.topperDesignId ?? Object.keys(doc.designs)[0]) : tree.topperDesignId })}
          />
        </div>
      </Section>
      <Section title={t('lights')}>
        <div className="space-y-2">
          <div className="flex gap-1.5">
            {lights.levels.map((on, i) => (
              <button key={i} className="chip" aria-pressed={on} onClick={() => patch('lights', { levels: lights.levels.map((x, j) => (j === i ? !x : x)) })} data-testid={`light-level-${i}`}>
                {i + 1}
              </button>
            ))}
          </div>
          <Segmented
            label={t('palette')}
            value={lights.palette}
            options={(['multi', 'warm', 'cool', 'red-green', 'gold'] as const).map((p) => ({ value: p, label: opt(p) }))}
            onChange={(v) => patch('lights', { palette: v })}
          />
          <Segmented
            label={t('blink')}
            value={lights.blink}
            options={(['steady', 'twinkle', 'chase', 'breathe'] as const).map((p) => ({ value: p, label: opt(p) }))}
            onChange={(v) => patch('lights', { blink: v })}
          />
          <Slider label={t('brightness')} value={lights.brightness} min={0} max={2} onChange={(v) => patch('lights', { brightness: v })} />
        </div>
      </Section>
      <Section title={t('room')} defaultOpen={false}>
        <div className="space-y-2">
          <Segmented label={t('wallpaper')} value={room.wallpaper} options={(['stripes', 'damask', 'plaid', 'wood', 'plain'] as const).map((v) => ({ value: v, label: opt(v) }))} onChange={(v) => patch('room', { wallpaper: v })} />
          <ColorRow label={t('color')} value={room.wallColor} onChange={(v) => patch('room', { wallColor: v })} swatches={['#E9DFBF', '#EDE6D6', '#D9C49A', '#7A1E22', '#2F4A3C', '#C9D6DF', '#F1D9D9']} />
          <Segmented label={t('floor')} value={room.floor} options={(['oak', 'walnut', 'tile'] as const).map((v) => ({ value: v, label: opt(v) }))} onChange={(v) => patch('room', { floor: v })} />
          <Segmented label={t('rug')} value={room.rug} options={(['persian', 'round', 'none'] as const).map((v) => ({ value: v, label: opt(v) }))} onChange={(v) => patch('room', { rug: v })} />
          <ColorRow label={t('curtain')} value={room.curtainColor} onChange={(v) => patch('room', { curtainColor: v })} />
          <ColorRow label={t('sofa')} value={room.sofaColor} onChange={(v) => patch('room', { sofaColor: v })} />
          <Toggle label={t('fireplace')} checked={room.fireplace} onChange={(v) => patch('room', { fireplace: v })} />
          <Slider label={t('fire')} value={room.fireIntensity} min={0} max={1.6} onChange={(v) => patch('room', { fireIntensity: v })} />
          <Toggle label={t('garland')} checked={room.garland} onChange={(v) => patch('room', { garland: v })} />
          <Toggle label={t('stockings')} checked={room.stockings} onChange={(v) => patch('room', { stockings: v })} />
          <Toggle label={t('wreath')} checked={room.wreath} onChange={(v) => patch('room', { wreath: v })} />
        </div>
      </Section>
      <Section title={t('gifts')} defaultOpen={false}>
        <button
          className="btn w-full justify-center"
          onClick={() => {
            const a = Math.random() * Math.PI * 1.4 - 0.7;
            const r = 0.7 + Math.random() * 0.6;
            const g: Gift3D = { id: uid('gift_'), x: Math.sin(a) * r, z: Math.cos(a) * r, w: 0.3 + Math.random() * 0.2, h: 0.22 + Math.random() * 0.2, d: 0.3 + Math.random() * 0.15, rotation: Math.random() - 0.5, paper: ['#C8102E', '#1E6B47', '#2B5DAA', '#D4A72C', '#E77FA6'][Math.floor(Math.random() * 5)], pattern: (['plain', 'stripes', 'dots', 'plaid', 'stars'] as const)[Math.floor(Math.random() * 5)], ribbon: '#E0B040' };
            commit({ k: 'patch', key: 'gifts', value: [...doc.gifts, g] });
          }}
          data-testid="add-gift"
        >
          <Icon name="gift" /> {t('addGift')}
        </button>
        <p className="mt-2 text-xs text-ink-soft">{doc.gifts.length} · {t('selectedOrnament')} → click</p>
      </Section>
      <Section title={t('effects')} defaultOpen={false}>
        <div className="space-y-2">
          <Slider label={t('filmLook')} value={post.film ?? 0.6} min={0} max={1} onChange={(v) => patch('post', { film: v })} testId="post-film" />
          <Slider label={t('bloom')} value={post.bloom} min={0} max={1.5} onChange={(v) => patch('post', { bloom: v })} />
          <Slider label={t('vignette')} value={post.vignette} min={0} max={1} onChange={(v) => patch('post', { vignette: v })} />
          <Slider label={t('exposure')} value={post.exposure} min={0.6} max={1.5} onChange={(v) => patch('post', { exposure: v })} />
          <Slider label={t('warmth')} value={post.warmth} min={-0.5} max={0.6} onChange={(v) => patch('post', { warmth: v })} />
          <Slider label={t('grain')} value={post.grain} min={0} max={0.2} onChange={(v) => patch('post', { grain: v })} />
          <Toggle label={t('dof')} checked={post.dof} onChange={(v) => patch('post', { dof: v })} />
        </div>
      </Section>
    </div>
  );
}

export function OrnamentPanel({ onClose }: { onClose: () => void }) {
  const t = useT();
  const opt = useOpt();
  const doc = useEditor3D((s) => s.doc);
  const id = useEditor3D((s) => s.selectedId);
  const commit = useEditor3D((s) => s.commit);
  const o = doc.ornaments.find((x) => x.id === id);
  if (!o) return null;
  const d = doc.designs[o.designId];
  const upd = (patch: Partial<typeof o>) => commit({ k: 'orn.update', id: o.id, patch });
  const updDesign = (patch: Partial<typeof d>) => {
    // copy-on-write so other ornaments sharing the design are not changed
    const shared = doc.ornaments.filter((x) => x.designId === d.id).length > 1;
    if (shared) {
      const nd = { ...d, ...patch, id: uid('d_') };
      commit({ k: 'design.put', design: nd });
      commit({ k: 'orn.update', id: o.id, patch: { designId: nd.id } });
    } else commit({ k: 'design.put', design: { ...d, ...patch } });
  };
  return (
    <div className="px-3" data-testid="ornament-panel">
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b-2 border-ink/15 bg-paper py-3">
        {d && <DesignThumb design={d} size={52} />}
        <div className="min-w-0 flex-1">
          <h3 className="section-title">{t('selectedOrnament')}</h3>
          <p className="truncate text-xs text-ink-soft">{d?.name || d?.type}</p>
        </div>
        <button className="btn btn-icon btn-ghost" onClick={onClose} aria-label={t('close')}>
          <Icon name="close" />
        </button>
      </div>
      <div className="space-y-2 py-3">
        <Slider label={t('size')} value={o.scale} min={0.4} max={2.2} onChange={(v) => upd({ scale: v })} testId="orn-scale" />
        <Slider label={t('rotation')} value={o.spin} min={-Math.PI} max={Math.PI} onChange={(v) => upd({ spin: v })} format={(v) => `${Math.round((v * 180) / Math.PI)}°`} testId="orn-rotation" />
        <Slider label={t('swing')} value={o.tilt} min={-0.3} max={0.6} onChange={(v) => upd({ tilt: v })} />
        <Slider label={t('depth')} value={o.depth} min={0} max={0.3} onChange={(v) => upd({ depth: v })} />
        <Slider label="u" value={o.u} min={0.02} max={0.93} onChange={(v) => upd({ u: v })} />
      </div>
      {d && (
        <Section title={t('material')}>
          <div className="space-y-2">
            <label className="block">
              <span className="label">{t('ornamentType')}</span>
              <select className="field" value={d.type} onChange={(e) => updDesign({ type: e.target.value as OrnamentType })} data-testid="orn-type">
                {ORNAMENT_TYPES.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
            <Segmented label={t('material')} value={d.material} options={MATERIALS.map((m) => ({ value: m, label: opt(m) }))} onChange={(v) => updDesign({ material: v })} />
            <ColorRow label={t('baseColor')} value={d.baseColor} onChange={(v) => updDesign({ baseColor: v })} />
            <ColorRow label={t('accentColor')} value={d.accentColor} onChange={(v) => updDesign({ accentColor: v })} />
            <Slider label={t('glow')} value={d.glow} min={0} max={1} onChange={(v) => updDesign({ glow: v })} />
          </div>
        </Section>
      )}
      <div className="sticky bottom-0 z-10 -mx-3 flex gap-2 border-t-2 border-ink/15 bg-paper px-3 py-2.5">
        <button
          className="btn flex-1 justify-center"
          onClick={() => {
            const nid = uid('o_');
            commit({ k: 'orn.add', ornament: { ...o, id: nid, theta: o.theta + 0.35 } });
            useEditor3D.getState().set({ selectedId: nid });
          }}
          data-testid="orn-duplicate"
        >
          <Icon name="copy" /> {t('duplicate')}
        </button>
        <button
          className="btn btn-primary flex-1 justify-center"
          onClick={() => {
            commit({ k: 'orn.remove', id: o.id });
            onClose();
          }}
          data-testid="orn-remove"
        >
          <Icon name="trash" /> {t('removeOrnament')}
        </button>
      </div>
    </div>
  );
}

export function GiftPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useT();
  const opt = useOpt();
  const doc = useEditor3D((s) => s.doc);
  const commit = useEditor3D((s) => s.commit);
  const g = doc.gifts.find((x) => x.id === id);
  if (!g) return null;
  const upd = (p: Partial<Gift3D>) => commit({ k: 'patch', key: 'gifts', value: doc.gifts.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  return (
    <div className="space-y-2 px-3" data-testid="gift-panel">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b-2 border-ink/15 bg-paper py-3">
        <h3 className="section-title">{t('gifts')}</h3>
        <button className="btn btn-icon btn-ghost" onClick={onClose} aria-label={t('close')}>
          <Icon name="close" />
        </button>
      </div>
      <ColorRow label={t('baseColor')} value={g.paper} onChange={(v) => upd({ paper: v })} />
      <ColorRow label={t('accentColor')} value={g.ribbon} onChange={(v) => upd({ ribbon: v })} />
      <Segmented label={t('material')} value={g.pattern} options={(['plain', 'stripes', 'dots', 'plaid', 'stars'] as const).map((v) => ({ value: v, label: opt(v) }))} onChange={(v) => upd({ pattern: v })} />
      <Slider label={t('width')} value={g.w} min={0.15} max={0.7} onChange={(v) => upd({ w: v, d: v * 0.9 })} />
      <Slider label={t('height')} value={g.h} min={0.12} max={0.6} onChange={(v) => upd({ h: v })} />
      <Slider label={t('rotation')} value={g.rotation} min={-Math.PI} max={Math.PI} onChange={(v) => upd({ rotation: v })} />
      <div className="sticky bottom-0 z-10 -mx-3 border-t-2 border-ink/15 bg-paper px-3 py-2.5">
        <button
          className="btn btn-primary w-full justify-center"
          onClick={() => {
            commit({ k: 'patch', key: 'gifts', value: doc.gifts.filter((x) => x.id !== id) });
            onClose();
          }}
        >
          <Icon name="trash" /> {t('delete')}
        </button>
      </div>
    </div>
  );
}
