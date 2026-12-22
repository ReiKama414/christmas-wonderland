// Wish-tree illustrations: the tree (viewBox 400×520) and full-bleed backdrops.
// All shapes are procedurally drawn for this project.
import { INK, heartPath, starPath } from './charms';

export interface TreeStyle {
  id: string;
  name: [string, string, string];
  base: string;
  light: string;
  dark: string;
  pot: string;
  potDeco: string;
  snow?: boolean;
  bulbs: string[];
}

export const TREE_STYLES: TreeStyle[] = [
  { id: 'fir', name: ['森林綠', 'Forest', 'もみの木'], base: '#4f9a68', light: '#7cc28e', dark: '#2f6e4a', pot: '#e8687a', potDeco: '#fff', bulbs: ['#ffe9a8', '#ffb3c4', '#bfe6ff', '#fff'] },
  { id: 'snowy', name: ['白雪', 'Snowy', '雪化粧'], base: '#3f8a63', light: '#6db58a', dark: '#285f43', pot: '#9ad7f0', potDeco: '#fff', snow: true, bulbs: ['#ffe9a8', '#fff', '#ffd0a8'] },
  { id: 'mint', name: ['薄荷', 'Mint', 'ミント'], base: '#86d3b8', light: '#b9ecd9', dark: '#5fb497', pot: '#ffb3c4', potDeco: '#fff', bulbs: ['#fff4c2', '#ff9fb4', '#fff'] },
  { id: 'pink', name: ['草莓牛奶', 'Strawberry milk', 'いちごミルク'], base: '#f5a3bb', light: '#ffd0dd', dark: '#dc7d99', pot: '#fff6ea', potDeco: '#f5a3bb', bulbs: ['#fff', '#fff4c2', '#bfe6ff'] },
  { id: 'blue', name: ['藍夜', 'Midnight', 'ミッドナイト'], base: '#5b7cc0', light: '#8ba9e2', dark: '#3e5b98', pot: '#f5c74e', potDeco: '#fff6ea', bulbs: ['#ffd95c', '#fff4c2', '#ffd95c'] },
  { id: 'matcha', name: ['抹茶', 'Matcha', '抹茶'], base: '#a3c46c', light: '#cde39c', dark: '#7c9c48', pot: '#c98f5f', potDeco: '#fff6ea', bulbs: ['#fff4c2', '#ff9fb4', '#ffe9a8'] },
];

export const SKIES = [
  { id: 'night', name: ['星空雪夜', 'Snowy night', '雪の夜'] as [string, string, string], dark: true },
  { id: 'dusk', name: ['粉紅黃昏', 'Pink dusk', 'ピンクの夕暮れ'] as [string, string, string], dark: false },
  { id: 'day', name: ['晴朗雪日', 'Snow day', '雪の日'] as [string, string, string], dark: false },
  { id: 'room', name: ['溫暖房間', 'Cozy room', 'あったかい部屋'] as [string, string, string], dark: false },
];

export const TOPPERS = [
  { id: 'star', name: ['星星', 'Star', '星'] as [string, string, string] },
  { id: 'bow', name: ['蝴蝶結', 'Bow', 'リボン'] as [string, string, string] },
  { id: 'heart', name: ['愛心', 'Heart', 'ハート'] as [string, string, string] },
  { id: 'moon', name: ['月亮', 'Moon', '月'] as [string, string, string] },
];

export const styleOf = (id: string) => TREE_STYLES.find((s) => s.id === id) ?? TREE_STYLES[0];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const CX = 200;
// [top, bottom, half width]
const TIERS: [number, number, number][] = [
  [258, 432, 182],
  [178, 340, 148],
  [104, 252, 114],
  [44, 166, 78],
];

function tierPath(top: number, bottom: number, hw: number, n: number) {
  const mid = (top + bottom) / 2;
  const b = bottom - 12;
  const w = (2 * hw) / n;
  let d = `M${CX - 9} ${top + 8}Q${CX} ${top - 6} ${CX + 9} ${top + 8}`;
  d += `Q${CX + hw * 0.5} ${mid + 6} ${CX + hw} ${b}`;
  for (let k = 0; k < n; k++) {
    const x2 = CX + hw - w * (k + 1);
    d += `A${(w / 2).toFixed(1)} 15 0 0 1 ${x2.toFixed(1)} ${b}`;
  }
  d += `Q${CX - hw * 0.5} ${mid + 6} ${CX - 9} ${top + 8}Z`;
  return d;
}

/** Points along a tier edge at fraction t (0 = tip, 1 = base). */
function edgeX(top: number, bottom: number, hw: number, t: number) {
  // quadratic edge approximation matching tierPath
  const p0 = 9;
  const p1 = hw * 0.5;
  const p2 = hw;
  const x = (1 - t) * (1 - t) * p0 + 2 * (1 - t) * t * p1 + t * t * p2;
  const y0 = top + 8;
  const y1 = (top + bottom) / 2 + 6;
  const y2 = bottom - 12;
  const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * y1 + t * t * y2;
  return { x, y };
}

function snowCap(top: number, bottom: number, hw: number, seed: number) {
  const r = rng(seed);
  const t = 0.42;
  const L = edgeX(top, bottom, hw, t);
  let d = `M${CX - 9} ${top + 8}Q${CX} ${top - 6} ${CX + 9} ${top + 8}`;
  // right edge down to t
  d += `Q${CX + L.x * 0.45} ${(top + L.y) / 2 + 2} ${CX + L.x} ${L.y}`;
  const n = 4;
  for (let k = 0; k < n; k++) {
    const x1 = CX + L.x - ((k + 1) * 2 * L.x) / n;
    const drip = 6 + r() * 12;
    d += `Q${(x1 + (L.x * 2) / n / 2).toFixed(1)} ${(L.y + drip).toFixed(1)} ${x1.toFixed(1)} ${(L.y - 2 + r() * 4).toFixed(1)}`;
  }
  d += `Q${CX - L.x * 0.45} ${(top + L.y) / 2 + 2} ${CX - 9} ${top + 8}Z`;
  return d;
}

function topperSvg(id: string) {
  const y = 40;
  switch (id) {
    case 'bow':
      return (
        `<g transform="translate(${CX} ${y})"><path d="M0 0C-14-22-40-16-36 2c3 12 22 12 36-2zM0 0c14-22 40-16 36 2-3 12-22 12-36-2z" fill="#ef5b6b" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
        `<path d="M-6 4l-12 26 9-2 5 8 8-28zM6 4l12 26-9-2-5 8-8-28z" fill="#ef5b6b" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><rect x="-9" y="-9" width="18" height="18" rx="7" fill="#d8445a" stroke="${INK}" stroke-width="3"/></g>`
      );
    case 'heart':
      return `<circle cx="${CX}" cy="${y - 2}" r="40" fill="url(#topGlow)"/><path d="${heartPath(CX, y - 2, 24)}" fill="#ff8fa8" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><ellipse cx="${CX - 10}" cy="${y - 12}" rx="6" ry="3.5" fill="#fff" opacity=".8" transform="rotate(-35 ${CX - 10} ${y - 12})"/>`;
    case 'moon':
      return `<circle cx="${CX}" cy="${y - 4}" r="42" fill="url(#topGlow)"/><path d="M${CX + 6} ${y - 30}a28 28 0 1 0 22 40 22 22 0 0 1-22-40z" fill="#ffe28a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><circle cx="${CX - 8}" cy="${y - 4}" r="2.4" fill="${INK}"/><path d="M${CX - 12} ${y + 6}q4 3 8 0" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
    default:
      return `<circle cx="${CX}" cy="${y}" r="46" fill="url(#topGlow)"/><path d="${starPath(CX, y + 2, 32, 15)}" fill="#ffd95c" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><ellipse cx="${CX - 9}" cy="${y - 8}" rx="5" ry="3" fill="#fff" opacity=".8" transform="rotate(-35 ${CX - 9} ${y - 8})"/>`;
  }
}

/** The tree illustration. `twinkle` adds CSS-animated bulbs. */
export function treeSvg(styleId: string, topper: string, opts: { twinkle?: boolean; id?: string } = {}): string {
  const st = styleOf(styleId);
  const uidp = opts.id ?? 'wt';
  const r = rng(7);
  let tiers = '';
  TIERS.forEach(([top, bottom, hw], i) => {
    const n = 4 + i * 0 + (i === 0 ? 3 : i === 1 ? 2 : i === 2 ? 1 : 0);
    const p = tierPath(top, bottom, hw, n);
    tiers += `<path d="${p}" fill="${st.dark}" transform="translate(0 10)" opacity=".9"/>`;
    tiers += `<path d="${p}" fill="url(#${uidp}-g)" stroke="${st.dark}" stroke-width="2.5" stroke-linejoin="round"/>`;
    // brush highlights
    for (let k = 0; k < 3 + i; k++) {
      const t = 0.35 + r() * 0.5;
      const e = edgeX(top, bottom, hw, t);
      const x = CX - e.x * (0.2 + r() * 0.6);
      const y = e.y - 4 - r() * 10;
      tiers += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}q8 -6 16 -2" fill="none" stroke="${st.light}" stroke-width="3.2" stroke-linecap="round" opacity=".85"/>`;
    }
    for (let k = 0; k < 2 + i; k++) {
      const t = 0.4 + r() * 0.45;
      const e = edgeX(top, bottom, hw, t);
      const x = CX + e.x * (0.15 + r() * 0.6);
      const y = e.y - 2 - r() * 12;
      tiers += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}q8 4 14 -2" fill="none" stroke="${st.dark}" stroke-width="2.6" stroke-linecap="round" opacity=".55"/>`;
    }
    if (st.snow) {
      // snow resting on every branch tip, plus a cap on the crown
      const b = bottom - 12;
      const w = (2 * hw) / n;
      for (let k = 0; k < n; k++) {
        const x = CX + hw - w * (k + 0.5);
        tiers += `<path d="M${(x - w * 0.42).toFixed(1)} ${b - 1}q${(w * 0.42).toFixed(1)} -14 ${(w * 0.84).toFixed(1)} 0q${(-w * 0.2).toFixed(1)} 9 ${(-w * 0.42).toFixed(1)} 4q${(-w * 0.22).toFixed(1)} 5 ${(-w * 0.42).toFixed(1)} -4z" fill="#fbfdff" stroke="#d6e4f0" stroke-width="1.6" stroke-linejoin="round"/>`;
      }
      if (i === TIERS.length - 1) tiers += `<path d="${snowCap(top, bottom, hw, 11 + i)}" fill="#fbfdff" stroke="#d6e4f0" stroke-width="2" stroke-linejoin="round"/>`;
    }
  });
  // garlands with bulbs
  let lights = '';
  TIERS.slice(0, 3).forEach(([top, bottom, hw], i) => {
    const t = 0.78;
    const e = edgeX(top, bottom, hw, t);
    const y = e.y;
    const x0 = CX - e.x + 6;
    const x1 = CX + e.x - 6;
    const sag = 22;
    lights += `<path d="M${x0} ${y}Q${CX} ${y + sag * 2} ${x1} ${y - 6}" fill="none" stroke="#3b2a20" stroke-width="1.6" opacity=".55"/>`;
    const count = 6 + (2 - i) * 2;
    for (let k = 1; k < count; k++) {
      const u = k / count;
      const bx = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * CX + u * u * x1;
      const by = (1 - u) * (1 - u) * y + 2 * (1 - u) * u * (y + sag * 2) + u * u * (y - 6);
      const c = st.bulbs[(k + i) % st.bulbs.length];
      const delay = ((k * 0.37 + i * 0.6) % 2).toFixed(2);
      lights += `<g class="${opts.twinkle ? 'wt-bulb' : ''}" style="animation-delay:${delay}s"><circle cx="${bx.toFixed(1)}" cy="${(by + 3).toFixed(1)}" r="9" fill="${c}" opacity=".35"/><circle cx="${bx.toFixed(1)}" cy="${(by + 3).toFixed(1)}" r="4.2" fill="${c}" stroke="#3b2a20" stroke-width="1.2"/></g>`;
    }
  });
  // sprinkle dots
  let dots = '';
  for (let k = 0; k < 26; k++) {
    const ti = Math.floor(r() * 4);
    const [top, bottom, hw] = TIERS[ti];
    const t = 0.3 + r() * 0.6;
    const e = edgeX(top, bottom, hw, t);
    const x = CX + (r() * 2 - 1) * e.x * 0.8;
    dots += `<circle cx="${x.toFixed(1)}" cy="${(e.y - 6 - r() * 20).toFixed(1)}" r="${(1.4 + r() * 1.6).toFixed(1)}" fill="#fff" opacity="${(0.35 + r() * 0.4).toFixed(2)}"/>`;
  }
  const pot =
    `<rect x="${CX - 16}" y="420" width="32" height="34" rx="4" fill="#8a5a3c" stroke="${INK}" stroke-width="3"/>` +
    `<path d="M${CX - 62} 446h124l-10 62a8 8 0 0 1-8 7H${CX - 44}a8 8 0 0 1-8-7z" fill="${st.pot}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
    `<rect x="${CX - 70}" y="436" width="140" height="20" rx="8" fill="${st.pot}" stroke="${INK}" stroke-width="3"/>` +
    `<g fill="none" stroke="${st.potDeco}" stroke-width="3" stroke-linecap="round" opacity=".9">${[-36, -12, 12, 36].map((x) => `<path d="M${CX + x - 6} 474l6 6 6-6M${CX + x - 6} 490l6 6 6-6"/>`).join('')}</g>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520" width="100%" height="100%">` +
    `<defs><linearGradient id="${uidp}-g" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${st.light}"/><stop offset=".45" stop-color="${st.base}"/><stop offset="1" stop-color="${st.dark}"/></linearGradient>` +
    `<radialGradient id="topGlow"><stop offset="0" stop-color="#fff6c2" stop-opacity=".9"/><stop offset="1" stop-color="#fff6c2" stop-opacity="0"/></radialGradient>` +
    `<filter id="${uidp}-w" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="4"/></filter></defs>` +
    `<ellipse cx="${CX}" cy="510" rx="120" ry="10" fill="#000" opacity=".18"/>` +
    pot +
    `<g filter="url(#${uidp}-w)">${tiers}</g>${dots}${lights}${topperSvg(topper)}</svg>`
  );
}

/** Ten hanging spots per page, in % of the tree box (x, y). */
export const SLOTS: [number, number][] = [
  [50, 27],
  [37, 42],
  [63, 42],
  [27, 58],
  [50, 56],
  [73, 58],
  [18, 75],
  [39, 74],
  [61, 74],
  [82, 75],
];
export const PER_PAGE = SLOTS.length;

/** Full-bleed backdrop (viewBox 1000×1000, anchored to the bottom). */
export function skySvg(id: string, prefix = 'bg'): string {
  return uniq(skyRaw(id), prefix);
}

function uniq(svg: string, p: string) {
  return svg.replace(/id="([\w-]+)"/g, `id="${p}-$1"`).replace(/url\(#([\w-]+)\)/g, `url(#${p}-$1)`);
}

function skyRaw(id: string): string {
  const r = rng(42);
  const stars = (n: number, color: string, maxY: number) =>
    Array.from({ length: n }, () => {
      const x = r() * 1000;
      const y = r() * maxY;
      const s = 0.8 + r() * 1.8;
      return r() > 0.85 ? `<path d="${starPath(x, y, s * 3, s * 1.1, 4, 0)}" fill="${color}" opacity=".9"/>` : `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${s.toFixed(1)}" fill="${color}" opacity="${(0.4 + r() * 0.5).toFixed(2)}"/>`;
    }).join('');
  const houses = (fill: string, roof: string) =>
    [
      [140, 830, 1],
      [230, 852, 0.8],
      [770, 838, 1.1],
      [860, 860, 0.8],
    ]
      .map(([x, y, s]) =>
        `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-30 0v-34l30-26 30 26V0z" fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M-38-30l38-34 38 34" fill="none" stroke="${roof}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M-38-30l38-34 38 34" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".0"/><rect x="-9" y="-28" width="18" height="16" rx="3" fill="#ffd27a" stroke="${INK}" stroke-width="2.5"/><circle cx="0" cy="-28" r="26" fill="#ffd27a" opacity=".12"/></g>`,
      )
      .join('');
  const pines = (fill: string) =>
    [
      [60, 860, 1.2],
      [320, 880, 0.9],
      [690, 872, 1],
      [950, 850, 1.3],
    ]
      .map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-90L-26-40h12L-34 0h68L14-40h12z" fill="${fill}"/><path d="M-10-62l10-6 10 6M-18-22l18-8 18 8" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"/></g>`)
      .join('');
  const hills = (far: string, near: string, shade: string) =>
    `<path d="M0 800C180 720 330 760 500 790S820 720 1000 770V1000H0z" fill="${far}"/>` +
    `<path d="M0 870C200 820 380 850 520 880S840 830 1000 860V1000H0z" fill="${near}"/>` +
    `<path d="M0 930C260 900 520 930 1000 910V1000H0z" fill="${shade}" opacity=".5"/>`;
  switch (id) {
    case 'dusk':
      return wrap(
        `<linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b39ae2"/><stop offset=".55" stop-color="#f5a9c0"/><stop offset="1" stop-color="#ffd8bd"/></linearGradient>`,
        `<rect width="1000" height="1000" fill="url(#sk)"/>${stars(40, '#fff', 380)}` +
          `<circle cx="820" cy="210" r="70" fill="#fff3d6" opacity=".9"/><circle cx="820" cy="210" r="130" fill="#fff3d6" opacity=".18"/>` +
          cloud(160, 260, 1.2, '#fff', 0.75) + cloud(620, 380, 0.9, '#fff', 0.6) + cloud(880, 520, 1.1, '#fff', 0.55) +
          hills('#e6c8ec', '#fff7fb', '#f2d9ef') + pines('#d69ab8') + houses('#fff', '#c97fa0'),
      );
    case 'day':
      return wrap(
        `<linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fd2f1"/><stop offset="1" stop-color="#eaf6fd"/></linearGradient>`,
        `<rect width="1000" height="1000" fill="url(#sk)"/>` +
          `<circle cx="180" cy="180" r="60" fill="#fff6c9"/><circle cx="180" cy="180" r="110" fill="#fff6c9" opacity=".3"/>` +
          cloud(420, 220, 1.3, '#fff', 0.95) + cloud(820, 320, 1, '#fff', 0.9) + cloud(120, 420, 0.8, '#fff', 0.85) +
          hills('#d5ebf7', '#ffffff', '#cfe3f0') + pines('#5cb88a') + houses('#fff6ea', '#ef7d8c'),
      );
    case 'room':
      return wrap(
        `<pattern id="stripe" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="#fbecd9"/><rect width="22" height="60" fill="#f6dfc4"/><circle cx="41" cy="30" r="3" fill="#f3cfc0"/></pattern>` +
          `<pattern id="floor" width="160" height="40" patternUnits="userSpaceOnUse"><rect width="160" height="40" fill="#d6a679"/><path d="M0 39.5h160M80 0v40" stroke="#b9875b" stroke-width="3"/></pattern>` +
          `<linearGradient id="win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22305e"/><stop offset="1" stop-color="#5a6aa8"/></linearGradient>`,
        `<rect width="1000" height="1000" fill="url(#stripe)"/>` +
          `<g transform="translate(110 250)"><rect x="-14" y="-14" width="268" height="328" rx="20" fill="#fff6ea" stroke="${INK}" stroke-width="4"/><rect width="240" height="300" rx="12" fill="url(#win)"/>${'<circle cx="60" cy="60" r="26" fill="#fff3c4"/>'}` +
          `<g fill="#fff">${Array.from({ length: 18 }, () => `<circle cx="${(r() * 230 + 5).toFixed(0)}" cy="${(r() * 290 + 5).toFixed(0)}" r="${(1.5 + r() * 2.5).toFixed(1)}"/>`).join('')}</g>` +
          `<path d="M0 240C60 210 140 230 240 220V300H0z" fill="#e8f0ff"/><path d="M120 0v300M0 150h240" stroke="#fff6ea" stroke-width="12"/>` +
          `<path d="M-20 -24C30 40 40 120 10 330H-40V-24z" fill="#ef7d8c" stroke="${INK}" stroke-width="3"/><path d="M260 -24C210 40 200 120 230 330H280V-24z" fill="#ef7d8c" stroke="${INK}" stroke-width="3"/></g>` +
          `<g transform="translate(760 270)"><rect x="-70" y="-70" width="140" height="140" rx="16" fill="#fff6ea" stroke="${INK}" stroke-width="4"/><rect x="-56" y="-56" width="112" height="112" rx="8" fill="#ffd0dd"/><path d="${heartPath(0, 0, 30)}" fill="#ef5b6b" stroke="${INK}" stroke-width="3"/></g>` +
          `<path d="M0 14Q250 64 500 14T1000 14" fill="none" stroke="#4f9a68" stroke-width="16" stroke-linecap="round"/>` +
          `<g>${Array.from({ length: 9 }, (_, i) => { const x = 60 + i * 110; const y = 14 + Math.sin((x / 1000) * Math.PI * 2) * -22 + 12; return `<circle cx="${x}" cy="${y.toFixed(0)}" r="9" fill="${['#ef5b6b', '#ffd95c', '#9ad7f0', '#ff9fb4'][i % 4]}" stroke="${INK}" stroke-width="2.5"/>`; }).join('')}</g>` +
          `<rect y="800" width="1000" height="200" fill="url(#floor)"/><rect y="790" width="1000" height="16" fill="#fff6ea" stroke="${INK}" stroke-width="3"/>` +
          `<ellipse cx="500" cy="920" rx="380" ry="62" fill="#ffc6d3" stroke="${INK}" stroke-width="4"/><ellipse cx="500" cy="920" rx="320" ry="44" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="14 12"/>`,
      );
    default:
      return wrap(
        `<linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121a36"/><stop offset=".6" stop-color="#26356a"/><stop offset="1" stop-color="#4b5d98"/></linearGradient>` +
          `<radialGradient id="moonGlow"><stop offset="0" stop-color="#fff6c9" stop-opacity=".55"/><stop offset="1" stop-color="#fff6c9" stop-opacity="0"/></radialGradient>`,
        `<rect width="1000" height="1000" fill="url(#sk)"/>${stars(120, '#fff7d6', 700)}` +
          `<circle cx="820" cy="170" r="150" fill="url(#moonGlow)"/><circle cx="820" cy="170" r="56" fill="#fff3c4"/><circle cx="800" cy="160" r="9" fill="#f1e2a8"/><circle cx="836" cy="190" r="6" fill="#f1e2a8"/>` +
          hills('#3f5290', '#e9f0ff', '#b9c8ee') + pines('#2f4a7a') + houses('#f6efe6', '#d8566a'),
      );
  }
}

function cloud(x: number, y: number, s: number, fill: string, op: number) {
  return `<g transform="translate(${x} ${y}) scale(${s})" opacity="${op}"><path d="M-80 20a30 30 0 0 1 20-48 40 40 0 0 1 74-10 32 32 0 0 1 56 22 24 24 0 0 1 10 36z" fill="${fill}"/></g>`;
}

function wrap(defs: string, body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMax slice" width="100%" height="100%"><defs>${defs}</defs>${body}</svg>`;
}
