// Small helpers for building SVG strings deterministically.

export type L3 = { en: string; zh: string; ja: string };

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  let r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))));
  r = f(r);
  g = f(g);
  b = f(b);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

export const svg = (body: string, w = 100, h = 100) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 2}" height="${h * 2}">${body}</svg>`;

export const radial = (id: string, c: string, cx = 35, cy = 30) =>
  `<radialGradient id="${id}" cx="${cx}%" cy="${cy}%" r="75%"><stop offset="0" stop-color="${shade(c, 0.55)}"/><stop offset="0.45" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -0.45)}"/></radialGradient>`;

export const linear = (id: string, a: string, b: string, vertical = true) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

export function starPath(cx: number, cy: number, outer: number, inner: number, points = 5, rot = -90): string {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = ((rot + (i * 180) / points) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
}

export function heartPath(cx: number, cy: number, s: number): string {
  return `M${cx},${cy + s * 0.9} C${cx - s * 1.3},${cy + s * 0.1} ${cx - s * 0.9},${cy - s * 0.95} ${cx},${cy - s * 0.35} C${cx + s * 0.9},${cy - s * 0.95} ${cx + s * 1.3},${cy + s * 0.1} ${cx},${cy + s * 0.9}Z`;
}

export const COLORS: Record<string, { hex: string; name: L3 }> = {
  red: { hex: '#C8102E', name: { en: 'Red', zh: '紅', ja: '赤' } },
  gold: { hex: '#D4A72C', name: { en: 'Gold', zh: '金', ja: '金' } },
  green: { hex: '#1E6B47', name: { en: 'Green', zh: '綠', ja: '緑' } },
  blue: { hex: '#2B5DAA', name: { en: 'Blue', zh: '藍', ja: '青' } },
  silver: { hex: '#AEB8C4', name: { en: 'Silver', zh: '銀', ja: '銀' } },
  pink: { hex: '#E77FA6', name: { en: 'Pink', zh: '粉', ja: 'ピンク' } },
  purple: { hex: '#6E4AA8', name: { en: 'Purple', zh: '紫', ja: '紫' } },
  white: { hex: '#F2EEE4', name: { en: 'Ivory', zh: '象牙白', ja: 'アイボリー' } },
  teal: { hex: '#2A9D8F', name: { en: 'Teal', zh: '青綠', ja: 'ティール' } },
  copper: { hex: '#B66A3C', name: { en: 'Copper', zh: '銅', ja: '銅' } },
  black: { hex: '#25232A', name: { en: 'Onyx', zh: '墨黑', ja: '黒' } },
  orange: { hex: '#E8833A', name: { en: 'Orange', zh: '橘', ja: 'オレンジ' } },
};
