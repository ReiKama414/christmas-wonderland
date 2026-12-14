// Generic, theme-independent decoration generators. Every asset is an original procedural SVG.
import { COLORS, heartPath, linear, radial, rng, shade, starPath, svg, type L3 } from './svg';

export type AssetCategory =
  | 'ornament'
  | 'bell'
  | 'star'
  | 'snowflake'
  | 'gift'
  | 'candy'
  | 'bow'
  | 'stocking'
  | 'animal'
  | 'food'
  | 'nature'
  | 'text'
  | 'light'
  | 'sky'
  | 'toy'
  | 'decor'
  | 'topper';

export interface AssetDef {
  id: string;
  name: L3;
  category: AssetCategory;
  tags: string[];
  colors: string[]; // dominant hex colors, used for color filtering
  theme?: string;
  /** aspect ratio w/h */
  aspect: number;
  render: () => string;
}

const ids = new Set<string>();
export function def(a: AssetDef): AssetDef {
  if (ids.has(a.id)) throw new Error('duplicate asset id ' + a.id);
  ids.add(a.id);
  return a;
}

const cap = (cx = 50, top = 8) =>
  `<rect x="${cx - 7}" y="${top + 4}" width="14" height="9" rx="2" fill="url(#capg)"/>` +
  `<circle cx="${cx}" cy="${top + 2}" r="4" fill="none" stroke="#9c7a24" stroke-width="2"/>` +
  linear('capg', '#f3d98a', '#8a6a1c').replace('<linearGradient', '<defs><linearGradient').replace('</linearGradient>', '</linearGradient></defs>');

// ------------------------------- Baubles ----------------------------------
const PATTERNS: { key: string; name: L3; draw: (c: string, r: () => number) => string }[] = [
  { key: 'plain', name: { en: 'Classic', zh: '經典', ja: 'クラシック' }, draw: () => '' },
  {
    key: 'stripes',
    name: { en: 'Striped', zh: '條紋', ja: 'ストライプ' },
    draw: (c) =>
      [40, 52, 64].map((y) => `<rect x="0" y="${y}" width="100" height="5" fill="${shade(c, 0.7)}" opacity="0.85"/>`).join(''),
  },
  {
    key: 'dots',
    name: { en: 'Polka', zh: '圓點', ja: '水玉' },
    draw: (c) => {
      let s = '';
      for (let y = 26; y < 96; y += 12) for (let x = 18 + ((y / 12) % 2) * 6; x < 90; x += 13) s += `<circle cx="${x}" cy="${y}" r="3" fill="${shade(c, 0.75)}"/>`;
      return s;
    },
  },
  {
    key: 'zigzag',
    name: { en: 'Zigzag', zh: '鋸齒', ja: 'ジグザグ' },
    draw: (c) =>
      `<polyline points="${Array.from({ length: 11 }, (_, i) => `${i * 10},${i % 2 ? 48 : 58}`).join(' ')}" fill="none" stroke="${shade(c, 0.8)}" stroke-width="4"/>` +
      `<polyline points="${Array.from({ length: 11 }, (_, i) => `${i * 10},${i % 2 ? 66 : 74}`).join(' ')}" fill="none" stroke="#f6e7b0" stroke-width="2.5"/>`,
  },
  {
    key: 'glitter',
    name: { en: 'Glitter', zh: '亮粉', ja: 'グリッター' },
    draw: (c, r) => {
      let s = '';
      for (let i = 0; i < 70; i++) s += `<circle cx="${(r() * 100).toFixed(1)}" cy="${(20 + r() * 80).toFixed(1)}" r="${(0.5 + r() * 1.3).toFixed(2)}" fill="${r() > 0.5 ? '#fff' : shade(c, 0.6)}" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`;
      return s;
    },
  },
  {
    key: 'snow',
    name: { en: 'Snowy', zh: '雪紋', ja: '雪模様' },
    draw: () => {
      const flake = (x: number, y: number, s: number) =>
        `<g transform="translate(${x} ${y})" stroke="#fff" stroke-width="1.4" stroke-linecap="round">${[0, 60, 120]
          .map((a) => `<line x1="${-s}" y1="0" x2="${s}" y2="0" transform="rotate(${a})"/>`)
          .join('')}</g>`;
      return flake(35, 50, 6) + flake(62, 42, 5) + flake(50, 70, 7) + flake(72, 66, 4) + flake(28, 72, 4);
    },
  },
];

const BAUBLE_COLORS = ['red', 'gold', 'green', 'blue', 'silver', 'pink', 'purple', 'teal'];

export function baubleSvg(hex: string, pattern: string, seed = 1): string {
  const p = PATTERNS.find((x) => x.key === pattern) ?? PATTERNS[0];
  const r = rng(seed);
  return svg(
    `<defs>${radial('bg', hex)}<clipPath id="cl"><circle cx="50" cy="58" r="38"/></clipPath></defs>` +
      `<circle cx="50" cy="58" r="38" fill="url(#bg)"/>` +
      `<g clip-path="url(#cl)">${p.draw(hex, r)}</g>` +
      `<ellipse cx="36" cy="42" rx="10" ry="6" fill="#fff" opacity="0.45" transform="rotate(-30 36 42)"/>` +
      `<circle cx="50" cy="58" r="38" fill="none" stroke="${shade(hex, -0.6)}" stroke-width="1" opacity="0.5"/>` +
      cap(50, 7),
  );
}

export function genericAssets(): AssetDef[] {
  const out: AssetDef[] = [];
  let seed = 11;
  // 8 colors × 6 patterns = 48 baubles
  for (const ck of BAUBLE_COLORS) {
    const c = COLORS[ck];
    for (const p of PATTERNS) {
      const s = seed++;
      out.push(
        def({
          id: `bauble-${ck}-${p.key}`,
          name: { en: `${c.name.en} ${p.name.en} Bauble`, zh: `${c.name.zh}色${p.name.zh}玻璃球`, ja: `${c.name.ja}の${p.name.ja}ボール` },
          category: 'ornament',
          tags: ['bauble', 'ball', p.key, ck, '玻璃球'],
          colors: [c.hex],
          aspect: 1,
          render: () => baubleSvg(c.hex, p.key, s),
        }),
      );
    }
  }
  // Teardrop & finial ornaments: 8
  for (const ck of BAUBLE_COLORS) {
    const c = COLORS[ck];
    out.push(
      def({
        id: `finial-${ck}`,
        name: { en: `${c.name.en} Finial`, zh: `${c.name.zh}色尖頂吊飾`, ja: `${c.name.ja}のフィニアル` },
        category: 'ornament',
        tags: ['finial', 'drop', ck],
        colors: [c.hex],
        aspect: 0.6,
        render: () =>
          svg(
            `<defs>${linear('g', shade(c.hex, 0.5), shade(c.hex, -0.5), false)}</defs>` +
              `<path d="M30 16 C10 30 6 52 30 62 C54 52 50 30 30 16Z" fill="url(#g)"/>` +
              `<path d="M30 62 C40 70 34 86 30 98 C26 86 20 70 30 62Z" fill="url(#g)"/>` +
              `<ellipse cx="30" cy="40" rx="20" ry="3" fill="${shade(c.hex, 0.75)}" opacity="0.7"/>` +
              `<ellipse cx="22" cy="32" rx="4" ry="8" fill="#fff" opacity="0.4"/>` +
              `<rect x="25" y="9" width="10" height="8" rx="2" fill="#d4a72c"/><circle cx="30" cy="6" r="3" fill="none" stroke="#9c7a24" stroke-width="1.6"/>`,
            60,
            100,
          ),
      }),
    );
  }
  // Bells: 6
  for (const ck of ['gold', 'silver', 'red', 'copper', 'green', 'blue']) {
    const c = COLORS[ck];
    out.push(
      def({
        id: `bell-${ck}`,
        name: { en: `${c.name.en} Bell`, zh: `${c.name.zh}色鈴鐺`, ja: `${c.name.ja}のベル` },
        category: 'bell',
        tags: ['bell', 'jingle', '鈴鐺', ck],
        colors: [c.hex],
        aspect: 1,
        render: () =>
          svg(
            `<defs>${linear('g', shade(c.hex, 0.55), shade(c.hex, -0.5), false)}</defs>` +
              `<path d="M50 16 C30 16 26 34 26 52 C26 66 18 72 14 78 L86 78 C82 72 74 66 74 52 C74 34 70 16 50 16Z" fill="url(#g)"/>` +
              `<rect x="12" y="76" width="76" height="7" rx="3.5" fill="${shade(c.hex, -0.25)}"/>` +
              `<circle cx="50" cy="88" r="7" fill="${shade(c.hex, -0.3)}"/>` +
              `<path d="M34 32 C36 24 42 22 46 22" stroke="#fff" stroke-width="3" fill="none" opacity="0.5" stroke-linecap="round"/>` +
              `<circle cx="50" cy="11" r="5" fill="none" stroke="${shade(c.hex, -0.4)}" stroke-width="2.5"/>` +
              `<path d="M30 14 C40 4 46 14 50 16 C54 14 60 4 70 14 C62 20 56 18 50 16 C44 18 38 20 30 14Z" fill="#b3202a"/>`,
          ),
      }),
    );
  }
  // Double bells
  for (const ck of ['gold', 'silver']) {
    const c = COLORS[ck];
    out.push(
      def({
        id: `bells-pair-${ck}`,
        name: { en: `${c.name.en} Twin Bells`, zh: `${c.name.zh}色雙鈴`, ja: `${c.name.ja}のツインベル` },
        category: 'bell',
        tags: ['bell', 'pair', ck],
        colors: [c.hex, '#b3202a'],
        aspect: 1.2,
        render: () => {
          const bell = (tx: number, rot: number) =>
            `<g transform="translate(${tx} 30) rotate(${rot})"><path d="M0 0 C-14 0 -17 14 -17 28 C-17 38 -22 42 -25 46 L25 46 C22 42 17 38 17 28 C17 14 14 0 0 0Z" fill="url(#g)"/><circle cx="0" cy="51" r="5" fill="${shade(c.hex, -0.35)}"/></g>`;
          return svg(
            `<defs>${linear('g', shade(c.hex, 0.5), shade(c.hex, -0.5), false)}</defs>` +
              bell(40, 18) +
              bell(80, -18) +
              `<path d="M44 22 C50 6 60 6 60 20 C60 6 70 6 76 22 C68 24 64 22 60 20 C56 22 52 24 44 22Z" fill="#b3202a"/><circle cx="60" cy="20" r="5" fill="#8f1520"/>` +
              `<path d="M58 24 L50 44 M62 24 L70 44" stroke="#b3202a" stroke-width="5" stroke-linecap="round"/>`,
            120,
            100,
          );
        },
      }),
    );
  }
  // Stars: 10
  const starDefs: [string, string, number, number][] = [
    ['gold', 'classic', 5, 0.45],
    ['gold', 'burst', 8, 0.5],
    ['silver', 'classic', 5, 0.45],
    ['silver', 'sharp', 4, 0.32],
    ['red', 'classic', 5, 0.45],
    ['white', 'soft', 6, 0.55],
    ['blue', 'sharp', 4, 0.32],
    ['copper', 'burst', 8, 0.5],
    ['pink', 'soft', 6, 0.55],
    ['teal', 'classic', 5, 0.45],
  ];
  for (const [ck, style, pts, ratio] of starDefs) {
    const c = COLORS[ck];
    out.push(
      def({
        id: `star-${ck}-${style}`,
        name: { en: `${c.name.en} ${style} Star`, zh: `${c.name.zh}色${{ classic: '經典', burst: '光芒', sharp: '尖角', soft: '圓潤' }[style]}星星`, ja: `${c.name.ja}の星` },
        category: 'star',
        tags: ['star', '星星', style, ck],
        colors: [c.hex],
        aspect: 1,
        render: () =>
          svg(
            `<defs>${radial('g', c.hex, 40, 35)}</defs>` +
              `<path d="${starPath(50, 52, 44, 44 * ratio, pts)}" fill="url(#g)" stroke="${shade(c.hex, -0.5)}" stroke-width="1.5" stroke-linejoin="round"/>` +
              `<path d="${starPath(50, 52, 30, 30 * ratio, pts)}" fill="none" stroke="#fff" stroke-width="1.2" opacity="0.5"/>` +
              `<circle cx="42" cy="40" r="4" fill="#fff" opacity="0.6"/>`,
          ),
      }),
    );
  }
  // Snowflakes: 12 procedurally different
  for (let i = 0; i < 12; i++) {
    const r = rng(500 + i);
    const branches = Array.from({ length: 3 }, () => ({ at: 0.3 + r() * 0.55, len: 0.15 + r() * 0.25, ang: 30 + r() * 30 }));
    const tint = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#cfe6ff' : '#e8f4ff';
    const width = 2 + r() * 2.5;
    const hex = r() > 0.5;
    out.push(
      def({
        id: `snowflake-${i + 1}`,
        name: { en: `Snowflake No.${i + 1}`, zh: `雪花 ${i + 1} 號`, ja: `雪の結晶 ${i + 1}` },
        category: 'snowflake',
        tags: ['snowflake', 'snow', '雪花', 'winter'],
        colors: [tint, '#8fb8e6'],
        aspect: 1,
        render: () => {
          let arm = `<line x1="0" y1="0" x2="0" y2="-42" />`;
          for (const b of branches) {
            const y = -42 * b.at;
            const l = 42 * b.len;
            const a = (b.ang * Math.PI) / 180;
            arm += `<line x1="0" y1="${y}" x2="${(l * Math.sin(a)).toFixed(1)}" y2="${(y - l * Math.cos(a)).toFixed(1)}"/><line x1="0" y1="${y}" x2="${(-l * Math.sin(a)).toFixed(1)}" y2="${(y - l * Math.cos(a)).toFixed(1)}"/>`;
          }
          const arms = [0, 60, 120, 180, 240, 300].map((d) => `<g transform="rotate(${d})">${arm}</g>`).join('');
          return svg(
            `<g transform="translate(50 50)" stroke="#6f9cd1" stroke-width="${width + 2}" stroke-linecap="round" opacity="0.55">${arms}</g>` +
              `<g transform="translate(50 50)" stroke="${tint}" stroke-width="${width}" stroke-linecap="round">${arms}${hex ? `<polygon points="0,-9 8,-4.5 8,4.5 0,9 -8,4.5 -8,-4.5" fill="${tint}"/>` : `<circle r="5" fill="${tint}"/>`}</g>`,
          );
        },
      }),
    );
  }
  // Gifts: 6 paper × 3 ribbon = 18
  const giftPapers: [string, string][] = [
    ['red', 'stripes'],
    ['green', 'dots'],
    ['blue', 'stars'],
    ['gold', 'plain'],
    ['purple', 'plaid'],
    ['white', 'dots'],
  ];
  const ribbons: [string, string][] = [
    ['gold', '#E0B040'],
    ['red', '#B3202A'],
    ['silver', '#E8ECF0'],
  ];
  for (const [ck, pat] of giftPapers)
    for (const [rk, rc] of ribbons) {
      if (ck === rk) continue;
      const c = COLORS[ck];
      out.push(
        def({
          id: `gift-${ck}-${pat}-${rk}`,
          name: { en: `${c.name.en} Gift (${rk} ribbon)`, zh: `${c.name.zh}色禮物盒`, ja: `${c.name.ja}のプレゼント` },
          category: 'gift',
          tags: ['gift', 'present', '禮物', pat, ck],
          colors: [c.hex, rc],
          aspect: 1,
          render: () => giftSvg(c.hex, pat, rc),
        }),
      );
    }
  // Candy: canes 6, lollipops 6, wrapped 6
  const candyCols = ['red', 'green', 'pink', 'blue', 'purple', 'orange'];
  for (const ck of candyCols) {
    const c = COLORS[ck];
    out.push(
      def({
        id: `candycane-${ck}`,
        name: { en: `${c.name.en} Candy Cane`, zh: `${c.name.zh}色拐杖糖`, ja: `${c.name.ja}のキャンディケイン` },
        category: 'candy',
        tags: ['candy', 'cane', '拐杖糖', ck],
        colors: [c.hex, '#ffffff'],
        aspect: 0.6,
        render: () => {
          const stripes = Array.from({ length: 9 }, (_, i) => `<line x1="0" y1="${i * 11}" x2="20" y2="${i * 11 + 9}" />`).join('');
          return svg(
            `<defs><pattern id="p" width="20" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><rect width="20" height="11" fill="#fff"/><rect width="20" height="5" fill="${c.hex}"/></pattern></defs>` +
              `<path d="M40 96 L40 30 C40 8 12 8 12 28" fill="none" stroke="${shade(c.hex, -0.5)}" stroke-width="15" stroke-linecap="round"/>` +
              `<path d="M40 96 L40 30 C40 8 12 8 12 28" fill="none" stroke="url(#p)" stroke-width="12" stroke-linecap="round"/>` +
              `<path d="M44 92 L44 32" stroke="#fff" stroke-width="2" opacity="0.5"/><g display="none">${stripes}</g>`,
            60,
            100,
          );
        },
      }),
    );
    out.push(
      def({
        id: `lollipop-${ck}`,
        name: { en: `${c.name.en} Swirl Lollipop`, zh: `${c.name.zh}色漩渦棒棒糖`, ja: `${c.name.ja}のペロペロキャンディ` },
        category: 'candy',
        tags: ['candy', 'lollipop', '棒棒糖', ck],
        colors: [c.hex, '#ffffff'],
        aspect: 0.7,
        render: () => {
          let spiral = '';
          for (let i = 0; i < 4; i++) spiral += `<path d="M35 35 m0 0 a${4 + i * 7} ${4 + i * 7} 0 0 1 ${4 + i * 7} ${4 + i * 7}" fill="none" stroke="#fff" stroke-width="4"/>`;
          return svg(
            `<rect x="32" y="58" width="6" height="40" rx="3" fill="#f3ead6" stroke="#cdbf9e"/>` +
              `<circle cx="35" cy="35" r="30" fill="${c.hex}" stroke="${shade(c.hex, -0.4)}" stroke-width="2"/>` +
              `<g transform="rotate(${candyCols.indexOf(ck) * 40} 35 35)">${spiral}</g><circle cx="26" cy="24" r="5" fill="#fff" opacity="0.5"/>`,
            70,
            100,
          );
        },
      }),
    );
    out.push(
      def({
        id: `wrapped-candy-${ck}`,
        name: { en: `${c.name.en} Wrapped Sweet`, zh: `${c.name.zh}色包裝糖`, ja: `${c.name.ja}の包みキャンディ` },
        category: 'candy',
        tags: ['candy', 'sweet', '糖果', ck],
        colors: [c.hex],
        aspect: 1.6,
        render: () =>
          svg(
            `<path d="M44 30 L10 12 L18 30 L8 48 Z" fill="${shade(c.hex, 0.25)}" stroke="${shade(c.hex, -0.4)}"/>` +
              `<path d="M116 30 L150 12 L142 30 L152 48 Z" fill="${shade(c.hex, 0.25)}" stroke="${shade(c.hex, -0.4)}"/>` +
              `<ellipse cx="80" cy="30" rx="38" ry="22" fill="${c.hex}" stroke="${shade(c.hex, -0.4)}" stroke-width="1.5"/>` +
              `<path d="M58 14 L72 46 M80 9 L94 50 M100 12 L110 40" stroke="#fff" stroke-width="5" opacity="0.8"/>` +
              `<ellipse cx="66" cy="20" rx="10" ry="4" fill="#fff" opacity="0.4"/>`,
            160,
            60,
          ),
      }),
    );
  }
  // Bows: 8
  for (const ck of ['red', 'gold', 'green', 'pink', 'blue', 'silver', 'purple', 'white']) {
    const c = COLORS[ck];
    out.push(
      def({
        id: `bow-${ck}`,
        name: { en: `${c.name.en} Bow`, zh: `${c.name.zh}色蝴蝶結`, ja: `${c.name.ja}のリボン` },
        category: 'bow',
        tags: ['bow', 'ribbon', '蝴蝶結', ck],
        colors: [c.hex],
        aspect: 1.2,
        render: () => bowSvg(c.hex),
      }),
    );
  }
  // Stockings: 8
  const stockingSets: [string, string, string][] = [
    ['red', '#ffffff', 'classic'],
    ['green', '#ffffff', 'classic'],
    ['gold', '#fff7e0', 'knit'],
    ['white', '#c8102e', 'knit'],
    ['pink', '#ffffff', 'hearts'],
    ['blue', '#ffffff', 'snow'],
    ['purple', '#f2e1ff', 'stars'],
    ['teal', '#ffffff', 'stripes'],
  ];
  for (const [ck, cuff, style] of stockingSets) {
    const c = COLORS[ck];
    out.push(
      def({
        id: `stocking-${ck}-${style}`,
        name: { en: `${c.name.en} ${style} Stocking`, zh: `${c.name.zh}色聖誕襪`, ja: `${c.name.ja}の靴下` },
        category: 'stocking',
        tags: ['stocking', 'sock', '聖誕襪', style, ck],
        colors: [c.hex, cuff],
        aspect: 0.8,
        render: () => stockingSvg(c.hex, cuff, style),
      }),
    );
  }
  // Hearts: 8
  for (const ck of ['red', 'pink', 'gold', 'white', 'purple', 'green', 'silver', 'copper']) {
    const c = COLORS[ck];
    out.push(
      def({
        id: `heart-${ck}`,
        name: { en: `${c.name.en} Heart`, zh: `${c.name.zh}色愛心`, ja: `${c.name.ja}のハート` },
        category: 'ornament',
        tags: ['heart', 'love', '愛心', ck],
        colors: [c.hex],
        aspect: 1,
        render: () =>
          svg(
            `<defs>${radial('g', c.hex)}</defs><path d="${heartPath(50, 52, 40)}" fill="url(#g)" stroke="${shade(c.hex, -0.5)}" stroke-width="1.5"/>` +
              `<path d="M30 36 C32 30 38 28 42 30" stroke="#fff" stroke-width="3.5" fill="none" opacity="0.55" stroke-linecap="round"/>` +
              `<circle cx="50" cy="12" r="3.5" fill="none" stroke="#a5852f" stroke-width="2"/><rect x="47" y="15" width="6" height="7" fill="#d4a72c"/>`,
          ),
      }),
    );
  }
  // Light bulbs: 8
  for (const ck of ['red', 'green', 'blue', 'gold', 'pink', 'purple', 'orange', 'teal']) {
    const c = COLORS[ck];
    out.push(
      def({
        id: `bulb-${ck}`,
        name: { en: `${c.name.en} Light Bulb`, zh: `${c.name.zh}色燈泡`, ja: `${c.name.ja}の電球` },
        category: 'light',
        tags: ['light', 'bulb', '燈泡', ck],
        colors: [c.hex],
        aspect: 0.6,
        render: () =>
          svg(
            `<defs><radialGradient id="glow"><stop offset="0" stop-color="${shade(c.hex, 0.5)}" stop-opacity="0.9"/><stop offset="1" stop-color="${c.hex}" stop-opacity="0"/></radialGradient></defs>` +
              `<circle cx="30" cy="62" r="30" fill="url(#glow)"/>` +
              `<path d="M30 30 C16 42 16 70 30 86 C44 70 44 42 30 30Z" fill="${shade(c.hex, 0.2)}" stroke="${shade(c.hex, -0.3)}"/>` +
              `<ellipse cx="25" cy="54" rx="3" ry="10" fill="#fff" opacity="0.6"/>` +
              `<rect x="22" y="16" width="16" height="16" rx="2" fill="#3a3f3a"/><path d="M22 20 h16 M22 25 h16" stroke="#555"/>`,
            60,
            100,
          ),
      }),
    );
  }
  return out;
}

export function giftSvg(hex: string, pattern: string, ribbon: string): string {
  const pat =
    pattern === 'stripes'
      ? `<pattern id="pp" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="${hex}"/><rect width="5" height="14" fill="${shade(hex, 0.35)}"/></pattern>`
      : pattern === 'dots'
        ? `<pattern id="pp" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="${hex}"/><circle cx="6" cy="6" r="2.2" fill="${shade(hex, 0.6)}"/></pattern>`
        : pattern === 'stars'
          ? `<pattern id="pp" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="${hex}"/><path d="${starPath(8, 8, 4, 1.8)}" fill="#f6e08a"/></pattern>`
          : pattern === 'plaid'
            ? `<pattern id="pp" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="${hex}"/><rect width="16" height="4" y="6" fill="${shade(hex, -0.35)}" opacity="0.7"/><rect height="16" width="4" x="6" fill="${shade(hex, -0.35)}" opacity="0.7"/><rect width="16" height="1" y="2" fill="${shade(hex, 0.5)}"/></pattern>`
            : `<pattern id="pp" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${hex}"/></pattern>`;
  return svg(
    `<defs>${pat}</defs>` +
      `<rect x="12" y="42" width="76" height="52" rx="2" fill="url(#pp)" stroke="${shade(hex, -0.5)}" stroke-width="1.2"/>` +
      `<rect x="12" y="42" width="76" height="52" fill="#000" opacity="0.08"/>` +
      `<rect x="8" y="32" width="84" height="14" rx="2" fill="url(#pp)" stroke="${shade(hex, -0.5)}" stroke-width="1.2"/>` +
      `<rect x="44" y="32" width="12" height="62" fill="${ribbon}" stroke="${shade(ribbon, -0.35)}" stroke-width="0.8"/>` +
      `<path d="M50 32 C34 12 20 20 30 30 C36 34 44 33 50 32Z M50 32 C66 12 80 20 70 30 C64 34 56 33 50 32Z" fill="${ribbon}" stroke="${shade(ribbon, -0.4)}" stroke-width="1"/>` +
      `<circle cx="50" cy="31" r="4.5" fill="${shade(ribbon, -0.15)}"/>`,
  );
}

export function bowSvg(hex: string): string {
  return svg(
    `<defs>${linear('g', shade(hex, 0.35), shade(hex, -0.35))}</defs>` +
      `<path d="M60 44 C38 14 8 18 12 40 C14 56 40 56 60 44Z" fill="url(#g)" stroke="${shade(hex, -0.5)}" stroke-width="1.5"/>` +
      `<path d="M60 44 C82 14 112 18 108 40 C106 56 80 56 60 44Z" fill="url(#g)" stroke="${shade(hex, -0.5)}" stroke-width="1.5"/>` +
      `<path d="M54 48 L36 92 L46 86 L52 96 L58 52Z" fill="${shade(hex, -0.1)}" stroke="${shade(hex, -0.5)}" stroke-width="1.2"/>` +
      `<path d="M66 48 L84 92 L74 86 L68 96 L62 52Z" fill="${shade(hex, -0.1)}" stroke="${shade(hex, -0.5)}" stroke-width="1.2"/>` +
      `<rect x="51" y="35" width="18" height="18" rx="5" fill="${shade(hex, -0.15)}" stroke="${shade(hex, -0.5)}" stroke-width="1.5"/>` +
      `<path d="M24 32 C30 26 40 28 48 36" stroke="#fff" stroke-width="2.5" fill="none" opacity="0.45" stroke-linecap="round"/>`,
    120,
    100,
  );
}

export function stockingSvg(hex: string, cuff: string, style: string): string {
  const body = 'M22 26 L62 26 L62 66 C62 66 76 70 76 84 C76 96 60 98 48 92 L24 80 C14 74 22 60 22 60 Z';
  let deco = '';
  if (style === 'knit') for (let y = 40; y < 90; y += 10) deco += `<path d="M18 ${y} q5 -4 10 0 t10 0 t10 0 t10 0 t10 0 t10 0" fill="none" stroke="${cuff}" stroke-width="2" opacity="0.7"/>`;
  if (style === 'hearts') deco = [36, 52, 68].map((y, i) => `<path d="${heartPath(36 + i * 8, y, 5)}" fill="${cuff}"/>`).join('');
  if (style === 'snow') deco = [[34, 40], [50, 52], [40, 68], [60, 80]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.5" fill="${cuff}"/>`).join('');
  if (style === 'stars') deco = [[34, 42], [52, 58], [62, 82]].map(([x, y]) => `<path d="${starPath(x, y, 5, 2.2)}" fill="${cuff}"/>`).join('');
  if (style === 'stripes') deco = [40, 54, 68].map((y) => `<rect x="18" y="${y}" width="50" height="6" fill="${cuff}" opacity="0.85"/>`).join('');
  if (style === 'classic') deco = `<path d="M50 74 C60 72 70 76 74 84" stroke="${shade(hex, 0.4)}" stroke-width="3" fill="none"/>`;
  return svg(
    `<defs><clipPath id="sc"><path d="${body}"/></clipPath></defs>` +
      `<path d="${body}" fill="${hex}" stroke="${shade(hex, -0.5)}" stroke-width="1.5"/>` +
      `<g clip-path="url(#sc)">${deco}<path d="M60 84 C64 94 72 96 76 88 L76 100 L50 100Z" fill="${shade(hex, -0.25)}"/></g>` +
      `<rect x="17" y="12" width="50" height="18" rx="6" fill="${cuff}" stroke="${shade(cuff, -0.3)}" stroke-width="1.2"/>` +
      `<circle cx="20" cy="10" r="4" fill="none" stroke="#9c7a24" stroke-width="2"/>`,
    80,
    100,
  );
}
