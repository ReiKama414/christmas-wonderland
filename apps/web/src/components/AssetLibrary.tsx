import { useEffect, useMemo, useState } from 'react';
import { COLOR_BUCKETS, THEMES_2D, assetDataUrl, searchAssets, uid, type AssetCategory } from '@cw/shared';
import { pickL3, useT } from '../i18n';
import { idb, type CustomAsset } from '../lib/idb';
import { ACCEPT, quickCutout } from '../lib/imageproc';
import { useSettings } from '../store/settings';
import { Icon, toast } from './ui';

export type AssetPick = { kind: 'asset'; id: string; aspect: number } | { kind: 'custom'; src: string; name: string };

const CATS: AssetCategory[] = ['ornament', 'bell', 'star', 'snowflake', 'gift', 'candy', 'bow', 'stocking', 'light', 'animal', 'nature', 'food', 'text', 'sky', 'decor', 'toy', 'topper'];
const BUCKET_HEX: Record<string, string> = { red: '#d33', orange: '#f08a3a', yellow: '#f2c94c', green: '#3a8f4f', teal: '#2a9d8f', blue: '#2b5daa', purple: '#7a4ab0', pink: '#ec8fb3', brown: '#8a5a32', white: '#f8f8f4', gray: '#9aa1a8', black: '#222' };

async function getList(k: string) {
  return (await idb.getKv<string[]>(k)) ?? [];
}

export function AssetLibrary({ onPick, themeId }: { onPick: (p: AssetPick) => void; themeId?: string }) {
  const t = useT();
  const locale = useSettings((s) => s.locale);
  const [text, setText] = useState('');
  const [cat, setCat] = useState<AssetCategory | 'all' | 'fav' | 'recent' | 'mine' | 'theme'>(themeId ? 'theme' : 'all');
  const [color, setColor] = useState<string | null>(null);
  const [fav, setFav] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [custom, setCustom] = useState<CustomAsset[]>([]);
  const [limit, setLimit] = useState(60);
  useEffect(() => {
    getList('fav-assets').then(setFav);
    getList('recent-assets').then(setRecent);
    idb.listAssets().then(setCustom);
  }, []);
  useEffect(() => setLimit(60), [text, cat, color]);
  const results = useMemo(() => {
    let list = searchAssets({ text, color: (color as any) ?? undefined, category: CATS.includes(cat as AssetCategory) ? (cat as AssetCategory) : undefined, theme: cat === 'theme' ? themeId : undefined });
    if (cat === 'fav') list = list.filter((a) => fav.includes(a.id));
    if (cat === 'recent') list = recent.map((id) => list.find((a) => a.id === id)).filter(Boolean) as typeof list;
    return list;
  }, [text, cat, color, fav, recent, themeId]);
  const pick = (id: string, aspect: number) => {
    const r = [id, ...recent.filter((x) => x !== id)].slice(0, 40);
    setRecent(r);
    idb.setKv('recent-assets', r);
    onPick({ kind: 'asset', id, aspect });
  };
  const toggleFav = (id: string) => {
    const f = fav.includes(id) ? fav.filter((x) => x !== id) : [id, ...fav];
    setFav(f);
    idb.setKv('fav-assets', f);
  };
  const themeName = THEMES_2D.find((x) => x.id === themeId);
  return (
    <div className="flex h-full flex-col" data-testid="asset-library">
      <div className="space-y-2 p-3 pb-2">
        <div className="relative">
          <Icon name="search" size={16} className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-60" />
          <input className="field !pl-8" placeholder={t('search')} value={text} onChange={(e) => setText(e.target.value)} data-testid="asset-search" />
        </div>
        <div className="scroll-thin flex gap-1 overflow-x-auto pb-1">
          {(['theme', 'all', 'fav', 'recent', 'mine'] as const).filter((c) => c !== 'theme' || themeId).map((c) => (
            <button key={c} className="chip shrink-0" aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c === 'theme' ? (themeName ? pickL3(locale, themeName.name) : t('theme')) : c === 'all' ? t('all') : c === 'fav' ? t('favorites') : c === 'recent' ? t('recent') : t('mine')}
            </button>
          ))}
        </div>
        <div className="scroll-thin flex gap-1 overflow-x-auto pb-1">
          {CATS.map((c) => (
            <button key={c} className="chip shrink-0 !text-[11px]" aria-pressed={cat === c} onClick={() => setCat(cat === c ? 'all' : c)}>
              {c}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label={t('color')}>
          {COLOR_BUCKETS.map((b) => (
            <button key={b} title={b} aria-label={b} aria-pressed={color === b} onClick={() => setColor(color === b ? null : b)} className={`h-5 w-5 rounded-full border-2 ${color === b ? 'border-ink ring-2 ring-brass' : 'border-ink/30'}`} style={{ background: BUCKET_HEX[b] }} />
          ))}
        </div>
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {cat === 'mine' ? (
          <div className="grid grid-cols-3 gap-2">
            <label className="tray-slot cursor-pointer flex-col text-[11px] font-bold">
              <Icon name="upload" />
              {t('upload')}
              <input
                type="file"
                accept={ACCEPT}
                className="hidden"
                data-testid="custom-asset-upload"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const dataUrl = await quickCutout(file, false);
                    const a: CustomAsset = { id: uid('ca_'), name: file.name, dataUrl, createdAt: new Date().toISOString() };
                    await idb.putAsset(a);
                    setCustom((l) => [a, ...l]);
                  } catch (err) {
                    toast((err as Error).message, 'error');
                  }
                }}
              />
            </label>
            {custom.map((a) => (
              <div key={a.id} className="relative">
                <button className="tray-slot w-full" draggable onDragStart={(e) => e.dataTransfer.setData('application/x-cw-custom', a.dataUrl)} onClick={() => onPick({ kind: 'custom', src: a.dataUrl, name: a.name })} aria-label={a.name}>
                  <img src={a.dataUrl} alt="" className="h-14 w-14 object-contain" />
                </button>
                <button
                  className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-ink bg-snow"
                  aria-label={t('delete')}
                  onClick={async () => {
                    await idb.deleteAsset(a.id);
                    setCustom((l) => l.filter((x) => x.id !== a.id));
                  }}
                >
                  <Icon name="close" size={10} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <>
            <p className="mb-1 text-[11px] font-bold text-ink-soft" data-testid="asset-count">
              {results.length}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {results.slice(0, limit).map((a) => (
                <div key={a.id} className="group relative">
                  <button
                    className="tray-slot w-full"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('application/x-cw-asset', a.id)}
                    onClick={() => pick(a.id, a.aspect)}
                    title={pickL3(locale, a.name)}
                    aria-label={pickL3(locale, a.name)}
                    data-testid="asset-item"
                  >
                    <img src={assetDataUrl(a.id)!} alt="" loading="lazy" className="h-14 w-14 object-contain" draggable={false} />
                  </button>
                  <button className={`absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-ink ${fav.includes(a.id) ? 'bg-cranberry text-snow' : 'bg-snow opacity-0 group-hover:opacity-100'}`} onClick={() => toggleFav(a.id)} aria-label={t('favorites')} aria-pressed={fav.includes(a.id)}>
                    <Icon name="heart" size={10} />
                  </button>
                </div>
              ))}
            </div>
            {results.length > limit && (
              <button className="btn mt-3 w-full justify-center" onClick={() => setLimit(limit + 60)}>
                {t('more')}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
