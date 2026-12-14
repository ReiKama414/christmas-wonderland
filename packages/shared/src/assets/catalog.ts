import { characterAssets, natureFoodTextAssets } from './characters';
import { genericAssets, type AssetDef } from './generic';
import { photoCatAssets } from './photoCats';
import { themedAssets } from './themes';

let cache: AssetDef[] | null = null;
let byId: Map<string, AssetDef> | null = null;
const svgCache = new Map<string, string>();

/** Full built-in asset catalog (300+ original procedural SVG decorations plus cut-out cat photos). */
export function getCatalog(): AssetDef[] {
  if (!cache) {
    cache = [...photoCatAssets(), ...genericAssets(), ...characterAssets(), ...natureFoodTextAssets(), ...themedAssets()];
    byId = new Map(cache.map((a) => [a.id, a]));
  }
  return cache;
}

export function getAsset(id: string): AssetDef | undefined {
  getCatalog();
  return byId!.get(id);
}

export function assetSvg(id: string): string | null {
  const hit = svgCache.get(id);
  if (hit) return hit;
  const a = getAsset(id);
  if (!a) return null;
  const s = a.render();
  svgCache.set(id, s);
  return s;
}

export function assetDataUrl(id: string): string | null {
  const s = assetSvg(id);
  return s ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s) : null;
}

function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const r = ((n >> 16) & 255) / 255,
    g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

export const COLOR_BUCKETS = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'brown', 'white', 'gray', 'black'] as const;
export type ColorBucket = (typeof COLOR_BUCKETS)[number];

export function colorBucket(hex: string): ColorBucket {
  const [h, s, l] = hexToHsl(hex);
  if (l > 0.88) return 'white';
  if (l < 0.16) return 'black';
  if (s < 0.14) return 'gray';
  if (h < 15 || h >= 345) return l > 0.7 ? 'pink' : 'red';
  if (h < 40) return l < 0.45 ? 'brown' : 'orange';
  if (h < 65) return l < 0.4 ? 'brown' : 'yellow';
  if (h < 160) return 'green';
  if (h < 195) return 'teal';
  if (h < 255) return 'blue';
  if (h < 300) return 'purple';
  return 'pink';
}

export interface AssetQuery {
  text?: string;
  category?: string | null;
  theme?: string | null;
  color?: ColorBucket | null;
}

export function searchAssets(q: AssetQuery): AssetDef[] {
  const text = q.text?.trim().toLowerCase();
  return getCatalog().filter((a) => {
    if (q.category && a.category !== q.category) return false;
    if (q.theme && a.theme !== q.theme) return false;
    if (q.color && !a.colors.some((c) => colorBucket(c) === q.color)) return false;
    if (text) {
      const hay = [a.id, a.name.en, a.name.zh, a.name.ja, ...a.tags].join(' ').toLowerCase();
      if (!text.split(/\s+/).every((t) => hay.includes(t))) return false;
    }
    return true;
  });
}
