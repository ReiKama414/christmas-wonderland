import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DEFAULT_FILTERS, ORNAMENT_TYPES, newDesign, uid, type MaskShape, type OrnamentDesign, type OrnamentMaterial, type OrnamentType } from '@cw/shared';
import { useOpt, useT, type OptionKey } from '../i18n';
import { useSettings } from '../store/settings';
import { idb } from '../lib/idb';
import { hangPointAt, renderOrnament2D } from '../lib/compose';
import { ACCEPT, canvasToDataUrl, fileToCanvas } from '../lib/imageproc';
import { AssetLibrary } from '../components/AssetLibrary';
import { ImageEditor } from '../components/ImageEditor';
import { DesignThumb } from '../components/OrnamentTray';
import { ColorRow, Icon, LangSwitch, Modal, Section, Segmented, Slider, toast } from '../components/ui';
import { FONTS, fontName } from '../lib/fonts';

const OrnamentPreview = lazy(() => import('../three/OrnamentPreview'));

const TYPE_LABELS: Record<OrnamentType, [string, string, string]> = {
  photoTag: ['照片吊牌', 'Photo tag', '写真タグ'],
  memeStandee: ['迷因立牌', 'Meme standee', 'ミーム立て札'],
  glassBall: ['玻璃球', 'Glass bauble', 'ガラス玉'],
  stocking: ['聖誕襪', 'Stocking', '靴下'],
  frame: ['相框', 'Photo frame', 'フォトフレーム'],
  acrylic: ['壓克力', 'Acrylic charm', 'アクリル'],
  woodSign: ['木牌', 'Wood sign', '木札'],
  metalTag: ['金屬吊牌', 'Metal tag', 'メタルタグ'],
  star: ['星星', 'Star', '星'],
  snowflake: ['雪花', 'Snowflake', '雪の結晶'],
  bow: ['蝴蝶結', 'Bow', 'リボン'],
  candy: ['糖果', 'Candy', 'キャンディ'],
  bell: ['鈴鐺', 'Bell', 'ベル'],
  plush: ['毛絨玩偶', 'Plush', 'ぬいぐるみ'],
  petPhoto: ['寵物照片', 'Pet photo', 'ペット写真'],
  heart: ['愛心', 'Heart', 'ハート'],
  envelope: ['信封', 'Envelope', '封筒'],
  giftBox: ['禮物盒', 'Gift box', 'ギフトボックス'],
  text: ['文字吊飾', 'Text ornament', '文字オーナメント'],
};
const MASKS: MaskShape[] = ['none', 'circle', 'rounded', 'heart', 'star', 'arch', 'hexagon', 'scallop'];
const MATERIALS: OrnamentMaterial[] = ['glossy', 'matte', 'metal', 'glass', 'wood', 'acrylic', 'felt', 'paper'];

export default function Workshop() {
  const t = useT();
  const opt = useOpt();
  const nav = useNavigate();
  const locale = useSettings((s) => s.locale);
  const locIdx = locale === 'zh-TW' ? 0 : locale === 'en' ? 1 : 2;
  const [design, setDesign] = useState<OrnamentDesign>(() => newDesign('photoTag', { name: 'My ornament', assetId: 'cat-gray-happy' }));
  const [saved, setSaved] = useState<OrnamentDesign[]>([]);
  const [editSrc, setEditSrc] = useState<string | HTMLCanvasElement | null>(null);
  const [pick, setPick] = useState(false);
  const [preview2d, setPreview2d] = useState<string | null>(null);
  const [raw, setRaw] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    idb.listDesigns().then(setSaved);
  }, []);
  useEffect(() => {
    let live = true;
    const h = setTimeout(() => renderOrnament2D(design, 360).then((c) => live && setPreview2d(c.toDataURL())), 80);
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [design]);
  const upd = (p: Partial<OrnamentDesign>) => setDesign((d) => ({ ...d, ...p }));

  const save = async () => {
    const d = { ...design, createdAt: design.createdAt || new Date().toISOString() };
    await idb.putDesign(d);
    setSaved((l) => [d, ...l.filter((x) => x.id !== d.id)]);
    toast(t('saveToLibrary') + ' ✓', 'success');
  };

  return (
    <div className="flex h-full flex-col bg-cream" data-testid="workshop">
      <header className="flex flex-wrap items-center gap-2 border-b-2 border-ink bg-paper px-3 py-2">
        <Link to="/" className="btn btn-icon btn-ghost" aria-label={t('back')}>
          <Icon name="home" />
        </Link>
        <h1 className="whitespace-nowrap font-display text-xl">{t('workshop')}</h1>
        <span className="flex-1" />
        <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>.btn]:flex-1 sm:[&>.btn]:flex-none">
        <button className="btn btn-gold" onClick={save} data-testid="save-design">
          <Icon name="heart" /> {t('saveToLibrary')}
        </button>
        <button
          className="btn btn-primary"
          onClick={async () => {
            await save();
            nav('/studio/3d');
          }}
          data-testid="use-in-3d"
        >
          {t('useIn3d')}
        </button>
        <button
          className="btn btn-pine"
          onClick={async () => {
            await save();
            nav('/studio/2d?tab=upload');
          }}
        >
          {t('useIn2d')}
        </button>
        </div>
        <div className="hidden md:block">
          <LangSwitch />
        </div>
      </header>
      <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[300px_1fr_340px] lg:overflow-hidden">
        {/* left: source */}
        <aside className="scroll-thin space-y-3 border-b-2 border-ink bg-paper p-3 lg:overflow-y-auto lg:border-b-0 lg:border-r-2">
          <h2 className="section-title">{t('image')}</h2>
          <label className="btn btn-primary w-full cursor-pointer justify-center">
            <Icon name="upload" /> {t('uploadPhoto')}
            <input
              type="file"
              accept={ACCEPT}
              className="hidden"
              data-testid="workshop-upload"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const c = await fileToCanvas(f, 1600);
                  const url = canvasToDataUrl(c, 1600);
                  setRaw(url);
                  setEditSrc(c);
                  upd({ name: f.name.replace(/\.\w+$/, '').slice(0, 40) });
                } catch (err) {
                  toast((err as Error).message, 'error');
                }
              }}
            />
          </label>
          <p className="text-[11px] text-ink-soft">PNG · JPG · JPEG · WebP · SVG · GIF</p>
          <div className="flex gap-2">
            <button className="btn flex-1 justify-center" disabled={!raw && !design.image} onClick={() => setEditSrc(raw ?? design.image)} data-testid="open-cutout">
              <Icon name="crop" /> {t('cutout')}
            </button>
            <button className="btn flex-1 justify-center" onClick={() => setPick(true)}>
              <Icon name="star" /> {t('stickers')}
            </button>
          </div>
          {(design.image || design.assetId) && (
            <button className="btn btn-ghost w-full justify-center text-xs" onClick={() => upd({ image: null, assetId: null })}>
              <Icon name="trash" size={14} /> {t('reset')}
            </button>
          )}
          <Section title={t('ornamentType')}>
            <div className="grid grid-cols-2 gap-1.5" data-testid="type-grid">
              {ORNAMENT_TYPES.map((ty) => (
                <button key={ty} className="chip justify-start" aria-pressed={design.type === ty} onClick={() => upd({ type: ty, mask: ty === 'glassBall' || ty === 'petPhoto' ? 'circle' : design.mask })} data-testid={`type-${ty}`}>
                  {TYPE_LABELS[ty][locIdx]}
                </button>
              ))}
            </div>
          </Section>
          <Section title={t('myOrnaments')}>
            <div className="grid grid-cols-4 gap-2" data-testid="saved-designs">
              {saved.map((d) => (
                <div key={d.id} className="relative">
                  <button className={`tray-slot w-full ${d.id === design.id ? '!border-cranberry' : ''}`} onClick={() => setDesign(d)} aria-label={d.name}>
                    <DesignThumb design={d} size={48} />
                  </button>
                  <button
                    className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-ink bg-snow"
                    aria-label={t('delete')}
                    onClick={async () => {
                      await idb.deleteDesign(d.id);
                      setSaved((l) => l.filter((x) => x.id !== d.id));
                    }}
                  >
                    <Icon name="close" size={10} />
                  </button>
                </div>
              ))}
              <button className="tray-slot" onClick={() => setDesign(newDesign(design.type, { name: 'My ornament' }))} aria-label={t('newWork')}>
                <Icon name="plus" />
              </button>
            </div>
          </Section>
        </aside>

        {/* center: previews */}
        <main className="grid min-h-[520px] gap-3 p-3 md:grid-cols-2 lg:min-h-0">
          <section className="panel flex flex-col overflow-hidden">
            <h2 className="section-title border-b-2 border-ink px-3 py-2">{t('preview2d')}</h2>
            <div
              ref={previewRef}
              className="checker relative flex flex-1 cursor-crosshair items-center justify-center p-4"
              title={t('hangPoint')}
              onClick={(e) => {
                const r = previewRef.current!.querySelector('img')?.getBoundingClientRect();
                if (!r) return;
                const x = (e.clientX - r.left) / r.width;
                const y = (e.clientY - r.top) / r.height;
                if (x >= 0 && x <= 1 && y >= 0 && y <= 1) upd({ hangPoint: hangPointAt(design.hangPoint, x, y) });
              }}
              data-testid="preview-2d"
            >
              {preview2d && <img src={preview2d} alt="" className="max-h-full max-w-full" style={{ width: 'min(100%, 360px)' }} draggable={false} />}
            </div>
            <p className="border-t-2 border-ink/15 px-3 py-1.5 text-[11px] text-ink-soft">
              {t('hangPoint')}: {design.hangPoint.x.toFixed(2)}, {design.hangPoint.y.toFixed(2)}
            </p>
          </section>
          <section className="panel flex min-h-[320px] flex-col overflow-hidden">
            <h2 className="section-title border-b-2 border-ink px-3 py-2">{t('preview3d')}</h2>
            <div className="flex-1">
              <Suspense fallback={<div className="h-full animate-pulse bg-night" />}>
                <OrnamentPreview design={design} />
              </Suspense>
            </div>
          </section>
        </main>

        {/* right: properties */}
        <aside className="scroll-thin border-t-2 border-ink bg-paper px-3 lg:overflow-y-auto lg:border-l-2 lg:border-t-0" aria-label={t('properties')}>
          <Section title={t('name')}>
            <input className="field" value={design.name} onChange={(e) => upd({ name: e.target.value })} data-testid="design-name" />
            {(design.type === 'text' || design.type === 'woodSign' || design.type === 'metalTag' || design.type === 'envelope') && (
              <div className="mt-2 space-y-2">
                <input className="field" placeholder="Joy" value={design.text ?? ''} onChange={(e) => upd({ text: e.target.value })} data-testid="design-text" />
                <select className="field" value={fontName(design.font)} onChange={(e) => upd({ font: e.target.value })} aria-label={t('font')}>
                  {FONTS.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </div>
            )}
          </Section>
          <Section title={t('shape')}>
            <Segmented value={design.mask} options={MASKS.map((m) => ({ value: m, label: opt(m) }))} onChange={(v) => upd({ mask: v })} />
          </Section>
          <Section title={t('stroke')}>
            <Slider label={t('stroke')} value={design.strokeWidth} min={0} max={24} step={1} onChange={(v) => upd({ strokeWidth: v })} testId="design-stroke" />
            <ColorRow label={t('color')} value={design.strokeColor} onChange={(v) => upd({ strokeColor: v })} swatches={['#ffffff', '#2a1c14', '#c8102e', '#d4a72c', '#1e6b47', '#e77fa6']} />
            <Slider label={t('opacity')} value={design.opacity} min={0.1} max={1} onChange={(v) => upd({ opacity: v })} />
          </Section>
          <Section title={t('filters')} defaultOpen={false}>
            <div className="space-y-1">
              <Slider label={opt('brightness')} value={design.filters.brightness} min={0.3} max={2} onChange={(v) => upd({ filters: { ...design.filters, brightness: v } })} />
              <Slider label={opt('contrast')} value={design.filters.contrast} min={0.3} max={2} onChange={(v) => upd({ filters: { ...design.filters, contrast: v } })} />
              <Slider label={opt('saturate')} value={design.filters.saturate} min={0} max={2.5} onChange={(v) => upd({ filters: { ...design.filters, saturate: v } })} />
              <Slider label={opt('hue')} value={design.filters.hue} min={-180} max={180} step={1} onChange={(v) => upd({ filters: { ...design.filters, hue: v } })} />
              <Slider label={opt('grayscale')} value={design.filters.grayscale} min={0} max={1} onChange={(v) => upd({ filters: { ...design.filters, grayscale: v } })} />
              <Slider label={opt('sepia')} value={design.filters.sepia} min={0} max={1} onChange={(v) => upd({ filters: { ...design.filters, sepia: v } })} />
              <Slider label={opt('blur')} value={design.filters.blur} min={0} max={8} step={0.5} onChange={(v) => upd({ filters: { ...design.filters, blur: v } })} />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(
                  [
                  ['vintage', { ...DEFAULT_FILTERS, sepia: 0.55, contrast: 1.1, saturate: 0.8 }],
                  ['noir', { ...DEFAULT_FILTERS, grayscale: 1, contrast: 1.25 }],
                  ['warmTone', { ...DEFAULT_FILTERS, hue: -12, saturate: 1.25, brightness: 1.05 }],
                  ['frost', { ...DEFAULT_FILTERS, hue: 18, saturate: 0.7, brightness: 1.12 }],
                  [null, DEFAULT_FILTERS],
                  ] as [OptionKey | null, typeof DEFAULT_FILTERS][]
                ).map(([n, f]) => (
                  <button key={n ?? 'reset'} className="chip" onClick={() => upd({ filters: f })}>
                    {n ? opt(n) : t('reset')}
                  </button>
                ))}
              </div>
            </div>
          </Section>
          <Section title={t('effects')}>
            <Slider label={t('shadow')} value={design.shadow} min={0} max={1} onChange={(v) => upd({ shadow: v })} />
            <Slider label={t('glow')} value={design.glow} min={0} max={1} onChange={(v) => upd({ glow: v })} testId="design-glow" />
            {design.glow > 0 && <ColorRow label={t('glow')} value={design.glowColor} onChange={(v) => upd({ glowColor: v })} swatches={['#ffe9a0', '#ffffff', '#ffb3cd', '#a7c4ff', '#9ff0c0']} />}
          </Section>
          <Section title={t('material')}>
            <Segmented value={design.material} options={MATERIALS.map((m) => ({ value: m, label: opt(m) }))} onChange={(v) => upd({ material: v })} />
            <div className="mt-2 space-y-2">
              <Slider label={t('thickness')} value={design.thickness} min={0.02} max={1} onChange={(v) => upd({ thickness: v })} testId="design-thickness" />
              <ColorRow label={t('baseColor')} value={design.baseColor} onChange={(v) => upd({ baseColor: v })} />
              <ColorRow label={t('accentColor')} value={design.accentColor} onChange={(v) => upd({ accentColor: v })} />
            </div>
          </Section>
          <Section title={t('hangPoint')}>
            <Slider label="X" value={design.hangPoint.x} min={0} max={1} onChange={(v) => upd({ hangPoint: { ...design.hangPoint, x: v } })} />
            <Slider label="Y" value={design.hangPoint.y} min={0} max={0.4} onChange={(v) => upd({ hangPoint: { ...design.hangPoint, y: v } })} />
          </Section>
        </aside>
      </div>

      <Modal open={!!editSrc} onClose={() => setEditSrc(null)} title={t('cutout')} wide>
        {editSrc && (
          <ImageEditor
            source={editSrc}
            onCancel={() => setEditSrc(null)}
            onDone={({ dataUrl }) => {
              upd({ image: dataUrl, assetId: null, id: design.id || uid('d_') });
              setEditSrc(null);
            }}
          />
        )}
      </Modal>
      <Modal open={pick} onClose={() => setPick(false)} title={t('stickers')} wide>
        <div className="h-[60vh]">
          <AssetLibrary
            onPick={(p) => {
              if (p.kind === 'asset') upd({ assetId: p.id, image: null });
              else upd({ image: p.src, assetId: null });
              setPick(false);
            }}
          />
        </div>
      </Modal>
    </div>
  );
}
