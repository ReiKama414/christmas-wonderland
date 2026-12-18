import { useEffect, useRef, useState } from 'react';
import { newDesign, type OrnamentDesign, type OrnamentType } from '@cw/shared';
import { useT } from '../i18n';
import { ornamentThumb } from '../lib/compose';
import { ACCEPT, quickCutout } from '../lib/imageproc';
import { Icon, Modal, toast } from './ui';

export type TrayTab = 'photo' | 'bauble' | 'bell' | 'star' | 'stocking' | 'mine' | 'lights';
export interface TrayItem {
  tab: Exclude<TrayTab, 'lights'>;
  design: OrnamentDesign;
  removable: boolean;
}

export function DesignThumb({ design, size = 64 }: { design: OrnamentDesign; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    ornamentThumb(design, 160).then((s) => live && setSrc(s));
    return () => {
      live = false;
    };
  }, [design]);
  return src ? <img src={src} alt={design.name || design.type} width={size} height={size} draggable={false} className="pointer-events-none select-none object-contain" style={{ width: size, height: size }} /> : <div style={{ width: size, height: size }} className="animate-pulse rounded-full bg-ink/10" />;
}

/** Light-string swatch drawn with SVG (bulbs on a wire). */
export function LightStringIcon({ size = 64 }: { size?: number }) {
  const colors = ['#ff4b3e', '#ffd166', '#5ad17a', '#57a6ff', '#ff7bd5'];
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden>
      <path d="M4 22 Q32 50 60 22" fill="none" stroke="#2f3b2a" strokeWidth="2" />
      {[10, 20, 32, 44, 54].map((x, i) => {
        const y = 22 + Math.sin((x / 64) * Math.PI) * 20;
        return (
          <g key={x}>
            <circle cx={x} cy={y + 6} r="7" fill={colors[i]} opacity="0.25" />
            <rect x={x - 2.5} y={y} width="5" height="3" fill="#6b6b6b" />
            <ellipse cx={x} cy={y + 7} rx="3.6" ry="5" fill={colors[i]} />
          </g>
        );
      })}
    </svg>
  );
}

const UPLOAD_KINDS: { label: string; type: OrnamentType; patch: Partial<OrnamentDesign> }[] = [
  { label: 'plain', type: 'memeStandee', patch: {} },
  { label: 'bauble', type: 'glassBall', patch: { baseColor: '#C8102E' } },
  { label: 'star', type: 'star', patch: { baseColor: '#C8102E' } },
  { label: 'stockingY', type: 'stocking', patch: { baseColor: '#E8B83A' } },
  { label: 'stockingW', type: 'stocking', patch: { baseColor: '#F4EFE6' } },
  { label: 'stockingP', type: 'stocking', patch: { baseColor: '#E77FA6' } },
];

export function OrnamentTray({
  items,
  tab,
  onTab,
  onDragStart,
  onRemove,
  onRestore,
  onCreate,
  showLights = true,
  lightsOn,
  compact,
  variant = 'panel',
}: {
  items: TrayItem[];
  tab: TrayTab;
  onTab: (t: TrayTab) => void;
  onDragStart: (item: { kind: 'design'; design: OrnamentDesign } | { kind: 'lights' }, e: React.PointerEvent) => void;
  onRemove?: (id: string) => void;
  onRestore?: () => void;
  onCreate: (d: OrnamentDesign) => void;
  showLights?: boolean;
  lightsOn?: number;
  compact?: boolean;
  /** 'bar': the reference video's tray, a dark wooden bar across the bottom with wide tabs and big tiles */
  variant?: 'panel' | 'bar';
}) {
  const bar = variant === 'bar';
  const thumb = compact ? 52 : bar ? 86 : 68;
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<File | null>(null);
  const [removeBg, setRemoveBg] = useState(true);
  const [busy, setBusy] = useState(false);
  // the uploaded photo, cut out once, so every choice previews the user's own picture
  const [cut, setCut] = useState<string | null>(null);
  useEffect(() => {
    setCut(null);
    if (!pending) return;
    let live = true;
    quickCutout(pending, removeBg)
      .then((img) => live && setCut(img))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [pending, removeBg]);
  const tabs: { id: TrayTab; label: string }[] = [
    { id: 'photo', label: t('trayPhotos') },
    { id: 'bauble', label: t('bauble') },
    { id: 'bell', label: t('bell') },
    { id: 'star', label: t('star') },
    { id: 'stocking', label: t('stockings') },
    { id: 'mine', label: t('myOrnaments') },
    ...(showLights ? [{ id: 'lights' as TrayTab, label: t('lights') }] : []),
  ];
  const count = (id: TrayTab) => (id === 'lights' ? (lightsOn ?? 0) : items.filter((i) => i.tab === id).length);
  const visible = items.filter((i) => i.tab === tab);

  const make = async (k: (typeof UPLOAD_KINDS)[number]) => {
    if (!pending) return;
    setBusy(true);
    try {
      const image = cut ?? (await quickCutout(pending, removeBg));
      const d = newDesign(k.type, { ...k.patch, image, name: pending.name.replace(/\.\w+$/, '').slice(0, 30), strokeWidth: k.type === 'memeStandee' ? 8 : 0 });
      onCreate(d);
      onTab('mine');
      setPending(null);
    } catch (e) {
      toast(`${t('failed')}: ${(e as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={bar ? 'tray-bar pointer-events-auto w-full px-3 pb-3 pt-2' : 'panel paper-grain pointer-events-auto w-full max-w-[60rem] px-2 pb-2 pt-1.5'} data-testid="ornament-tray" data-variant={variant}>
      {/* only the tabs scroll; upload and restore stay reachable at every width */}
      <div className={`flex items-center gap-1.5 ${bar ? 'pb-2' : 'pb-1.5'}`}>
      <div className={`scroll-thin flex min-w-0 flex-1 items-center overflow-x-auto ${bar ? 'gap-2 pt-2.5 pb-0.5 pr-1' : 'gap-1 py-0.5'}`} role="tablist">
        {tabs.map((x) =>
          bar ? (
            <button key={x.id} role="tab" aria-selected={tab === x.id} className="tray-bar-tab" aria-pressed={tab === x.id} onClick={() => onTab(x.id)} data-testid={`tray-tab-${x.id}`}>
              {x.label}
              <span className="tray-bar-count">{count(x.id)}</span>
            </button>
          ) : (
            <button key={x.id} role="tab" aria-selected={tab === x.id} className="chip relative shrink-0" aria-pressed={tab === x.id} onClick={() => onTab(x.id)} data-testid={`tray-tab-${x.id}`}>
              {x.label}
              <span className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-cranberry px-1 text-[10px] text-snow">{count(x.id)}</span>
            </button>
          ),
        )}
        </div>
        <button className="btn shrink-0 !px-2.5 !py-1 text-xs" aria-label={t('uploadPhoto')} title={t('uploadPhoto')} onClick={() => fileRef.current?.click()} data-testid="tray-upload">
          <Icon name="upload" size={15} /> <span className="hidden sm:inline">{t('uploadPhoto')}</span>
        </button>
        {onRestore && !bar && (
          <button className="btn btn-gold shrink-0 !px-2.5 !py-1 text-xs" aria-label={t('restore')} title={t('restore')} onClick={onRestore} data-testid="tray-restore">
            <Icon name="refresh" size={15} /> <span className="hidden sm:inline">{t('restore')}</span>
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          data-testid="tray-file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setPending(f);
            e.target.value = '';
          }}
        />
      </div>
      <div className={bar ? 'flex gap-3' : ''}>
      <div className={`scroll-thin flex overflow-x-auto ${bar ? 'min-h-[112px] min-w-0 flex-1 gap-3 pb-0.5 pr-1.5 pt-1.5' : `gap-2 ${compact ? 'min-h-[64px]' : 'min-h-[84px]'}`}`}>
        {tab === 'lights' ? (
          <div className="flex items-center gap-3">
            <button className="tray-slot shrink-0 touch-none" onPointerDown={(e) => onDragStart({ kind: 'lights' }, e)} aria-label={t('lights')} data-testid="tray-lights">
              <LightStringIcon size={thumb} />
            </button>
            <p className={`max-w-md text-xs font-bold ${bar ? 'text-paper/85' : 'text-ink-soft'}`}>{t('lightHint')}</p>
          </div>
        ) : visible.length === 0 ? (
          <p className={`self-center px-2 text-xs font-bold ${bar ? 'text-paper/85' : 'text-ink-soft'}`}>{t('dragHint')}</p>
        ) : (
          visible.map((it) => (
            <div key={it.design.id} className="relative shrink-0">
              <button className="tray-slot touch-none" onPointerDown={(e) => onDragStart({ kind: 'design', design: it.design }, e)} aria-label={it.design.name || it.design.type} data-testid="tray-item" data-design={it.design.id}>
                <DesignThumb design={it.design} size={thumb} />
              </button>
              {it.removable && onRemove && (
                <button className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-ink bg-snow text-ink hover:bg-cranberry hover:text-snow" onClick={() => onRemove(it.design.id)} aria-label={t('delete')} data-testid="tray-remove">
                  <Icon name="close" size={11} />
                </button>
              )}
            </div>
          ))
        )}
      </div>
        {bar && onRestore && (
          <button className="tray-slot tray-restore mt-1.5 shrink-0" aria-label={t('restore')} title={t('restore')} onClick={onRestore} data-testid="tray-restore">
            <Icon name="refresh" size={26} />
            <span>{t('restore')}</span>
          </button>
        )}
      </div>
      <Modal open={!!pending} onClose={() => setPending(null)} title={t('ornamentType')}>
        <label className="mb-3 flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} /> {t('autoRemoveBg')}
        </label>
        <div className="grid grid-cols-3 gap-2" data-testid="upload-kinds" data-preview={cut ? 'photo' : 'sample'}>
          {UPLOAD_KINDS.map((k) => (
            <button key={k.label} className="btn flex-col !py-3" disabled={busy} onClick={() => make(k)} data-testid={`upload-kind-${k.label}`}>
              <DesignThumb
                design={newDesign(k.type, { ...k.patch, ...(cut ? { image: cut } : { assetId: 'cat-gray-happy' }), strokeWidth: k.type === 'memeStandee' ? 8 : 0, id: 'preview-' + k.label + (cut ? cut.length : '') })}
                size={76}
              />
              <span className="text-xs">{k.label.startsWith('stocking') ? t(k.label as 'stockingY' | 'stockingW' | 'stockingP') : k.label === 'plain' ? t('cutout') : k.label === 'bauble' ? t('bauble') : t('star')}</span>
            </button>
          ))}
        </div>
        {busy && <p className="mt-3 text-sm font-bold">{t('saving')}</p>}
      </Modal>
    </div>
  );
}
