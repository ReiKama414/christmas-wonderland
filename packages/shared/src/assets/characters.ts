// Original character, nature, food, text and sky decorations.
import { def, type AssetDef } from './generic';
import { heartPath, linear, radial, rng, shade, starPath, svg, type L3 } from './svg';

const SANTA_HAT = (x: number, y: number, s = 1, rot = -12) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><path d="M-22 6 C-18 -18 6 -30 26 -20 C14 -14 10 -4 12 6Z" fill="#c8102e" stroke="#7d0a1c" stroke-width="1.5"/><circle cx="27" cy="-20" r="6" fill="#fff" stroke="#ddd"/><rect x="-26" y="2" width="42" height="11" rx="5.5" fill="#fff" stroke="#ddd"/></g>`;

/** Puts a hat on a finished animal, moved down so the pompom stays inside the 100×100 artboard. */
const withHat = (body: string, y = 20) => `<g transform="translate(0 12)">${body}${SANTA_HAT(51, y, 0.92)}</g>`;

type Expr = 'happy' | 'sleepy' | 'wow' | 'smug';

/**
 * The house style for animal faces: "owo" — big wide-set eyes with the mouth tucked between them on nearly the
 * same line, low on the head. `v` swaps the w-mouth for a tiny beak ("ovo"); `dark` is for dark fur.
 */
function owo(expr: Expr, cx: number, y: number, opt: { d?: number; s?: number; dark?: boolean; mouth?: 'w' | 'v' | 'none'; nose?: string | null; cheeks?: boolean } = {}) {
  const { d = 16, s = 1, dark = false, mouth: m = 'w', nose = null, cheeks = true } = opt;
  const ink = '#2a1e17';
  const line = dark ? '#f4ead9' : ink;
  const eye = (x: number) => {
    if (expr === 'sleepy') return `<path d="M${x - 5 * s} ${y - 1} q${5 * s} ${5.5 * s} ${10 * s} 0" stroke="${line}" stroke-width="${2.4 * s}" fill="none" stroke-linecap="round"/>`;
    const r = (expr === 'wow' ? 6 : 5) * s;
    const ry = r * 1.12;
    return (
      (dark ? `<ellipse cx="${x}" cy="${y}" rx="${r + 1.6 * s}" ry="${ry + 1.6 * s}" fill="#ffe08a"/>` : '') +
      `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="${ink}"/>` +
      // smug: a lid across the top of each eye
      (expr === 'smug' ? `<path d="M${x - r - 1} ${y - ry * 0.42} h${r * 2 + 2}" stroke="${ink}" stroke-width="${2.6 * s}" stroke-linecap="round"/>` : '')
    );
  };
  const my = y + 1.5 * s;
  const w = 4.2 * s;
  const lips =
    m === 'none'
      ? ''
      : m === 'v'
        ? `<path d="M${cx - 5 * s} ${my - 2.5 * s} Q${cx} ${my - 5.5 * s} ${cx + 5 * s} ${my - 2.5 * s} Q${cx + 2 * s} ${my + 4 * s} ${cx} ${my + 4.5 * s} Q${cx - 2 * s} ${my + 4 * s} ${cx - 5 * s} ${my - 2.5 * s}Z" fill="#f5a63a" stroke="#b86f1c" stroke-width="${1.2 * s}" stroke-linejoin="round"/>`
        : (expr === 'wow' ? `<path d="M${cx - w * 0.62} ${my + 2.2 * s} Q${cx} ${my + 9 * s} ${cx + w * 0.62} ${my + 2.2 * s}Z" fill="#e8798a" stroke="${line}" stroke-width="${1.4 * s}" stroke-linejoin="round"/>` : '') +
          `<path d="M${cx - w} ${my} q${w / 2} ${4.6 * s} ${w} 0 q${w / 2} ${4.6 * s} ${w} 0" stroke="${line}" stroke-width="${2 * s}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  return (
    (cheeks ? `<ellipse cx="${cx - d - 7.5 * s}" cy="${y + 7.5 * s}" rx="${5 * s}" ry="${3 * s}" fill="#ff8fa3" opacity="0.55"/><ellipse cx="${cx + d + 7.5 * s}" cy="${y + 7.5 * s}" rx="${5 * s}" ry="${3 * s}" fill="#ff8fa3" opacity="0.55"/>` : '') +
    eye(cx - d) +
    eye(cx + d) +
    (nose ? `<ellipse cx="${cx}" cy="${my - 2.6 * s}" rx="${2.5 * s}" ry="${1.7 * s}" fill="${nose}"/>` : '') +
    lips
  );
}

const CATS: { key: string; name: L3; base: string; patch?: string; stripe?: string }[] = [
  { key: 'ginger', name: { en: 'Ginger Cat', zh: '橘貓', ja: '茶トラ' }, base: '#E8964A', stripe: '#C46A26' },
  { key: 'black', name: { en: 'Black Cat', zh: '黑貓', ja: '黒猫' }, base: '#2D2A30' },
  { key: 'white', name: { en: 'White Cat', zh: '白貓', ja: '白猫' }, base: '#F5F1EA' },
  { key: 'gray', name: { en: 'Gray Tabby', zh: '灰虎斑', ja: 'サバトラ' }, base: '#9A9AA0', stripe: '#5F5F66' },
  { key: 'calico', name: { en: 'Calico', zh: '三花貓', ja: '三毛猫' }, base: '#F5F1EA', patch: '#E8964A', stripe: '#2D2A30' },
  { key: 'siamese', name: { en: 'Pointed Cat', zh: '暹羅貓', ja: 'シャム猫' }, base: '#EFE2C8', patch: '#5A4030' },
];
const EXPRS: [Expr, L3][] = [
  ['happy', { en: 'Happy', zh: '開心', ja: 'にこにこ' }],
  ['wow', { en: 'Surprised', zh: '驚訝', ja: 'びっくり' }],
];

export function catSvg(base: string, expr: Expr, opts: { patch?: string; stripe?: string; hat?: boolean } = {}) {
  const dark = base === '#2D2A30';
  const line = dark ? '#151318' : shade(base, -0.42);
  const innerEar = dark ? '#7a5560' : '#F7B3B8';
  const face = dark ? '#3c3840' : base;
  const stripes = opts.stripe
    ? `<g stroke="${opts.stripe}" stroke-linecap="round" fill="none"><path d="M50 27 v9 M42 28.5 l1.2 6.5 M58 28.5 l-1.2 6.5" stroke-width="3.2"/><path d="M15 52 l7 1.6 M85 52 l-7 1.6" stroke-width="2.6"/></g>`
    : '';
  const patch = opts.patch ? `<path d="M52 26.5 C70 26 84 36 86 50 C74 52 58 44 52 26.5Z" fill="${opts.patch}"/>` : '';
  // squashed, mochi-round head with small wide-set ears
  const body =
    `<g stroke="${line}" stroke-width="2.4" stroke-linejoin="round"><path d="M16 46 C13 30 14 19 18 15 C23 14 35 21 41 29Z" fill="${base}"/><path d="M84 46 C87 30 86 19 82 15 C77 14 65 21 59 29Z" fill="${opts.patch ?? base}"/></g>` +
      `<path d="M20 35 C19 27 19 23 20.5 21 C24 21 30 25 33 29Z" fill="${innerEar}"/><path d="M80 35 C81 27 81 23 79.5 21 C76 21 70 25 67 29Z" fill="${innerEar}"/>` +
      `<path d="M50 26 C74 26 89 39 89 57 C89 76 73 86 50 86 C27 86 11 76 11 57 C11 39 26 26 50 26Z" fill="${face}" stroke="${line}" stroke-width="2.4"/>` +
      patch +
      stripes +
      owo(expr, 50, 61, { d: 17, dark, nose: dark ? '#e08a98' : '#E77F8F' });
  return svg(opts.hat ? withHat(body) : body);
}

type DogKind = 'beagle' | 'shiba' | 'poodle' | 'pug';
const DOGS: { key: DogKind; name: L3; base: string; ear: string; mask?: string }[] = [
  { key: 'beagle', name: { en: 'Beagle-ish Pup', zh: '米格魯', ja: 'ビーグル風' }, base: '#FBF4E8', ear: '#9A6538', mask: '#D69A58' },
  { key: 'shiba', name: { en: 'Shiba-ish Pup', zh: '柴犬', ja: '柴犬風' }, base: '#EBA95F', ear: '#EBA95F', mask: '#FFF6E8' },
  { key: 'poodle', name: { en: 'Fluffy Pup', zh: '貴賓', ja: 'プードル風' }, base: '#F5E6D3', ear: '#E2C6A6' },
  { key: 'pug', name: { en: 'Pug-ish Pup', zh: '巴哥', ja: 'パグ風' }, base: '#EBD3AA', ear: '#4a3d38', mask: '#5a4a43' },
];

export function dogSvg(base: string, ear: string, expr: Expr, mask?: string, hat = false, kind: DogKind = 'beagle') {
  const line = shade(base, -0.45);
  const earLine = shade(ear, -0.35);
  const HEAD = 'M50 25 C73 25 87 38 87 57 C87 76 72 86 50 86 C28 86 13 76 13 57 C13 38 27 25 50 25Z';
  const head = `<path d="${HEAD}" fill="${base}" stroke="${line}" stroke-width="2.4"/>`;
  const both = (d: string, fill: string, stroke: string) => [1, -1].map((k) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"${k < 0 ? ' transform="translate(100 0) scale(-1 1)"' : ''}/>`).join('');
  const puff = (pts: [number, number, number][], fill: string, stroke: string) =>
    pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/>`).join('') + pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r - 1.1}" fill="${fill}"/>`).join('');
  const muzzle = (fill: string) => `<ellipse cx="50" cy="65" rx="10.5" ry="7.5" fill="${fill}"/>`;
  let body: string;
  if (kind === 'shiba')
    body =
      both('M16 46 C13 30 14 18 19 15 C25 15 35 22 40 29Z', ear, line) +
      both('M20.5 34 C20 27 20 23 21.5 21.5 C25 22 29 25 32 28Z', '#F7C7B0', 'none') +
      head +
      `<path d="M15.5 62 C22 54 33 54 41 59 C46 55 54 55 59 59 C67 54 78 54 84.5 62 C82 77 69 84.8 50 84.8 C31 84.8 18 77 15.5 62Z" fill="${mask}"/>` +
      `<ellipse cx="34" cy="48" rx="3.6" ry="2.4" fill="${mask}"/><ellipse cx="66" cy="48" rx="3.6" ry="2.4" fill="${mask}"/>`;
  else if (kind === 'poodle')
    body =
      puff([[14, 50, 10], [12, 63, 10.5], [17, 74, 8.5], [86, 50, 10], [88, 63, 10.5], [83, 74, 8.5]], ear, earLine) +
      head +
      puff([[36, 27, 9.5], [64, 27, 9.5], [50, 21, 12]], base, line) +
      muzzle('#fffaf2');
  else if (kind === 'pug')
    body = head + both('M17 44 C12 34 15 25 24 25 C32 26 35 33 32 39 C28 44 22 46 17 44Z', ear, earLine) + `<path d="M43 36 q7 4 14 0 M45 42 q5 3 10 0" stroke="${line}" stroke-width="2" fill="none" stroke-linecap="round"/><ellipse cx="50" cy="65" rx="13" ry="9" fill="${mask}" opacity="0.9"/>`;
  else
    body =
      head +
      `<path d="M46 26.5 C28 27 15 39 14.5 56 C26 60 38 56 42 46 C44 40 46 34 46 26.5Z M54 26.5 C72 27 85 39 85.5 56 C74 60 62 56 58 46 C56 40 54 34 54 26.5Z" fill="${mask}"/>` +
      both('M22 32 C8 36 3 54 8 69 C11 76 19 75 22 67 C25 57 24 44 29 35Z', ear, earLine) +
      muzzle('#fff');
  const face = owo(expr, 50, 61, { d: 17, nose: '#2a1e17' });
  body += kind === 'pug' ? face.replace(/stroke="#2a1e17" stroke-width="2" fill="none"/, 'stroke="#f4ead9" stroke-width="2" fill="none"') : face;
  return svg(hat ? withHat(body, kind === 'poodle' ? 17 : 20) : body);
}

function critter(id: string, name: L3, tags: string[], colors: string[], body: string, aspect = 1): AssetDef {
  return def({ id, name, category: 'animal', tags, colors, aspect, render: () => svg(body, Math.round(100 * aspect), 100) });
}

export function characterAssets(): AssetDef[] {
  const out: AssetDef[] = [];
  for (const c of CATS)
    for (const [ex, exName] of EXPRS) {
      for (const hat of [false, true]) {
        if (!hat && ex === 'wow' && c.key !== 'black' && c.key !== 'white') continue; // keep the set curated
        out.push(
          def({
            id: `cat-${c.key}-${ex}${hat ? '-hat' : ''}`,
            name: { en: `${c.name.en} (${exName.en}${hat ? ', Santa hat' : ''})`, zh: `${exName.zh}${c.name.zh}${hat ? '（聖誕帽）' : ''}`, ja: `${exName.ja}${c.name.ja}${hat ? '（サンタ帽）' : ''}` },
            category: 'animal',
            tags: ['cat', '貓', '猫', c.key, ex, ...(hat ? ['santa', 'hat'] : [])],
            colors: [c.base, ...(c.patch ? [c.patch] : [])],
            aspect: 1,
            render: () => catSvg(c.base, ex, { patch: c.patch, stripe: c.stripe, hat }),
          }),
        );
      }
    }
  for (const d of DOGS)
    for (const [ex, exName] of [EXPRS[0], [EXPRS[1][0], EXPRS[1][1]] as [Expr, L3]]) {
      out.push(
        def({
          id: `dog-${d.key}-${ex}`,
          name: { en: `${d.name.en} (${exName.en})`, zh: `${exName.zh}${d.name.zh}`, ja: `${exName.ja}${d.name.ja}` },
          category: 'animal',
          tags: ['dog', '狗', '犬', d.key, ex],
          colors: [d.base, d.ear],
          aspect: 1,
          render: () => dogSvg(d.base, d.ear, ex, d.mask, ex === 'happy', d.key),
        }),
      );
    }
  // Other critters
  out.push(
    critter('penguin', { en: 'Penguin', zh: '企鵝', ja: 'ペンギン' }, ['penguin', '企鵝'], ['#22252e', '#ffffff'],
      `<ellipse cx="50" cy="58" rx="30" ry="38" fill="#22252e"/><path d="M50 44 C44 33 26 36 27 54 C28 80 36 92 50 92 C64 92 72 80 73 54 C74 36 56 33 50 44Z" fill="#fff"/>${owo('happy', 50, 52, { d: 12, s: 0.85, mouth: 'v' })}<path d="M36 92 h10 M54 92 h10" stroke="#f0a030" stroke-width="5" stroke-linecap="round"/>${SANTA_HAT(50, 26, 0.72, -8)}<path d="M20 60 q-8 10 2 20 M80 60 q8 10 -2 20" stroke="#22252e" stroke-width="8" fill="none" stroke-linecap="round"/>`),
    critter('penguin-scarf', { en: 'Penguin with Scarf', zh: '圍巾企鵝', ja: 'マフラーペンギン' }, ['penguin', 'scarf'], ['#22252e', '#c8102e'],
      `<ellipse cx="50" cy="58" rx="30" ry="38" fill="#2c3340"/><path d="M50 34 C44 24 27 28 28 46 C28 80 36 92 50 92 C64 92 72 80 72 46 C73 28 56 24 50 34Z" fill="#fff"/>${owo('wow', 50, 44, { d: 12, s: 0.8, mouth: 'v' })}<rect x="23" y="57" width="54" height="9" rx="4" fill="#c8102e"/><rect x="58" y="61" width="9" height="22" rx="3" fill="#c8102e"/><path d="M36 94 h10 M54 94 h10" stroke="#f0a030" stroke-width="5" stroke-linecap="round"/>`),
    critter('reindeer', { en: 'Reindeer', zh: '麋鹿', ja: 'トナカイ' }, ['reindeer', 'deer', '麋鹿'], ['#8a5a33', '#c8102e'],
      `<path d="M30 30 C24 18 28 8 24 2 M28 18 l-10 -6 M70 30 C76 18 72 8 76 2 M72 18 l10 -6" stroke="#6b4423" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse cx="50" cy="56" rx="28" ry="32" fill="#a26d3f" stroke="#5b3a1e" stroke-width="2"/><ellipse cx="22" cy="40" rx="9" ry="5" fill="#a26d3f" transform="rotate(-30 22 40)"/><ellipse cx="78" cy="40" rx="9" ry="5" fill="#a26d3f" transform="rotate(30 78 40)"/><ellipse cx="50" cy="69" rx="15" ry="11" fill="#e6c6a0"/>${owo('happy', 50, 60, { d: 15, s: 0.95, mouth: 'none' })}<circle cx="50" cy="61" r="6" fill="#d6202e"/><path d="M45.5 69.5 q2.2 4 4.5 0 q2.2 4 4.5 0" stroke="#2a1e17" stroke-width="2" fill="none" stroke-linecap="round"/>`),
    critter('polar-bear', { en: 'Polar Bear', zh: '北極熊', ja: 'シロクマ' }, ['bear', 'polar', '熊'], ['#f5f3ee', '#2a1e17'],
      `<circle cx="24" cy="28" r="11" fill="#f5f3ee" stroke="#c9c4ba" stroke-width="2"/><circle cx="76" cy="28" r="11" fill="#f5f3ee" stroke="#c9c4ba" stroke-width="2"/><circle cx="50" cy="56" r="34" fill="#f5f3ee" stroke="#c9c4ba" stroke-width="2"/><ellipse cx="50" cy="65" rx="11" ry="7.5" fill="#fff" stroke="#e3ded4"/>${owo('sleepy', 50, 61, { d: 18, nose: '#2a1e17' })}`),
    critter('brown-bear', { en: 'Teddy Bear', zh: '泰迪熊', ja: 'テディベア' }, ['bear', 'teddy', '熊', 'plush'], ['#a8713f', '#c8102e'],
      `<circle cx="24" cy="28" r="11" fill="#a8713f"/><circle cx="24" cy="28" r="5" fill="#d9a873"/><circle cx="76" cy="28" r="11" fill="#a8713f"/><circle cx="76" cy="28" r="5" fill="#d9a873"/><circle cx="50" cy="56" r="34" fill="#b67c46"/><ellipse cx="50" cy="65" rx="12" ry="8.5" fill="#f0d2a8"/>${owo('happy', 50, 61, { d: 18, nose: '#2a1e17' })}<path d="M30 86 L50 80 L70 86 L64 94 L50 88 L36 94Z" fill="#c8102e"/>`),
    critter('snowman', { en: 'Snowman', zh: '雪人', ja: '雪だるま' }, ['snowman', '雪人'], ['#ffffff', '#c8102e'],
      `<circle cx="50" cy="72" r="24" fill="#fff" stroke="#cfd8e3" stroke-width="2"/><circle cx="50" cy="36" r="18" fill="#fff" stroke="#cfd8e3" stroke-width="2"/><ellipse cx="41" cy="37" rx="3.1" ry="3.6" fill="#2a1e17"/><ellipse cx="59" cy="37" rx="3.1" ry="3.6" fill="#2a1e17"/><path d="M47.5 36 L58 41.5 L47.2 40.6Z" fill="#f08a24"/><rect x="34" y="50" width="32" height="7" rx="3" fill="#c8102e"/><rect x="56" y="54" width="7" height="16" rx="2" fill="#c8102e"/><circle cx="50" cy="68" r="2.5" fill="#333"/><circle cx="50" cy="78" r="2.5" fill="#333"/><rect x="36" y="12" width="28" height="8" fill="#25232a"/><rect x="40" y="0" width="20" height="14" fill="#25232a"/>`),
    critter('snowman-hat', { en: 'Snowman in Beanie', zh: '毛帽雪人', ja: 'ニット帽の雪だるま' }, ['snowman', 'beanie'], ['#ffffff', '#2b5daa'],
      `<circle cx="50" cy="72" r="24" fill="#fff" stroke="#cfd8e3" stroke-width="2"/><circle cx="50" cy="38" r="18" fill="#fff" stroke="#cfd8e3" stroke-width="2"/><ellipse cx="41" cy="41" rx="3.1" ry="3.6" fill="#2a1e17"/><ellipse cx="59" cy="41" rx="3.1" ry="3.6" fill="#2a1e17"/><path d="M47.5 40 L58 45.5 L47.2 44.6Z" fill="#f08a24"/><path d="M32 30 C32 12 68 12 68 30Z" fill="#2b5daa"/><rect x="30" y="26" width="40" height="7" rx="3" fill="#e8ecf0"/><circle cx="50" cy="10" r="5" fill="#e8ecf0"/><path d="M26 70 L8 58 M74 70 L92 58" stroke="#6b4423" stroke-width="3" stroke-linecap="round"/>`),
    critter('robin', { en: 'Winter Robin', zh: '知更鳥', ja: 'コマドリ' }, ['bird', 'robin', '鳥'], ['#8a5a33', '#d9532e'],
      `<path d="M22 60 C10 58 8 70 14 78 C22 78 26 72 26 66Z M78 60 C90 58 92 70 86 78 C78 78 74 72 74 66Z" fill="#6b4423"/><path d="M46 24 q-2 -10 4 -14 q0 7 4 14Z" fill="#8a5a33"/><ellipse cx="50" cy="55" rx="33" ry="33" fill="#9a6a40"/><path d="M50 40 C40 32 24 38 23 52 C22 74 34 87 50 87 C66 87 78 74 77 52 C76 38 60 32 50 40Z" fill="#e2683f"/><ellipse cx="50" cy="76" rx="17" ry="10.5" fill="#fbeedd"/>${owo('happy', 50, 54, { d: 14, s: 0.95, mouth: 'v', cheeks: false })}<path d="M42 86 v8 M54 86 v8" stroke="#6b4423" stroke-width="3"/>`),
    critter('fox', { en: 'Snow Fox', zh: '雪狐', ja: 'キツネ' }, ['fox', '狐狸'], ['#e0702e', '#ffffff'],
      `<path d="M18 46 L24 10 L42 34Z M82 46 L76 10 L58 34Z" fill="#e0702e"/><path d="M22 32 L26 18 L36 31Z M78 32 L74 18 L64 31Z" fill="#5b3524"/><path d="M50 30 C74 30 90 42 90 58 C86 76 68 86 50 86 C32 86 14 76 10 58 C10 42 26 30 50 30Z" fill="#ee8142"/><path d="M11 60 C22 54 36 56 43 61 C47 57 53 57 57 61 C64 56 78 54 89 60 C84 77 67 86 50 86 C33 86 16 77 11 60Z" fill="#fff"/>${owo('smug', 50, 62, { d: 17, nose: '#2a1e17' })}`),
    critter('owl', { en: 'Little Owl', zh: '小貓頭鷹', ja: 'ふくろう' }, ['owl', '貓頭鷹'], ['#8a6a4a', '#f3d98a'],
      `<path d="M22 20 L34 32 L50 26 L66 32 L78 20 L80 70 C80 88 20 88 20 70Z" fill="#8a6a4a"/><circle cx="36" cy="50" r="14" fill="#f9efd6"/><circle cx="64" cy="50" r="14" fill="#f9efd6"/>${owo('wow', 50, 51, { d: 14, mouth: 'v', cheeks: false })}<path d="M30 72 q5 4 10 0 q5 4 10 0 q5 4 10 0 q5 4 10 0" stroke="#5b4430" fill="none" stroke-width="2"/>`),
  );
  return out;
}

// --------------------------- Nature / food / text --------------------------
export function natureFoodTextAssets(): AssetDef[] {
  const out: AssetDef[] = [];
  const add = (id: string, name: L3, category: AssetDef['category'], tags: string[], colors: string[], body: string, w = 100, h = 100) =>
    out.push(def({ id, name, category, tags, colors, aspect: w / h, render: () => svg(body, w, h) }));

  const holly = (rot: number) =>
    `<g transform="rotate(${rot} 50 50)"><path d="M50 50 C44 40 30 38 22 30 C26 36 18 38 20 44 C14 44 16 50 10 52 C20 58 38 58 50 50Z" fill="#1E6B47" stroke="#0f3d28" stroke-width="1.5"/><path d="M50 50 L18 44" stroke="#5fa37f" stroke-width="1.2"/></g>`;
  add('holly', { en: 'Holly Sprig', zh: '冬青', ja: 'ヒイラギ' }, 'nature', ['holly', '冬青', 'leaf'], ['#1E6B47', '#c8102e'],
    holly(0) + holly(150) + `<circle cx="50" cy="48" r="7" fill="#c8102e"/><circle cx="58" cy="54" r="6.5" fill="#b00d27"/><circle cx="46" cy="57" r="6" fill="#d9182f"/><circle cx="48" cy="46" r="2" fill="#fff" opacity="0.6"/>`);
  add('holly-gold', { en: 'Gilded Holly', zh: '金色冬青', ja: '金のヒイラギ' }, 'nature', ['holly', 'gold'], ['#D4A72C'],
    `<defs>${linear('g', '#f6dc8c', '#9c7a24')}</defs>` + holly(10).replaceAll('#1E6B47', 'url(#g)').replaceAll('#0f3d28', '#7a5c14') + holly(160).replaceAll('#1E6B47', 'url(#g)').replaceAll('#0f3d28', '#7a5c14') + `<circle cx="50" cy="50" r="7" fill="#c8102e"/><circle cx="58" cy="56" r="6" fill="#c8102e"/>`);
  for (const [i, col] of ['#c8102e', '#f2eee4', '#e77fa6', '#d4a72c'].entries()) {
    const petals = Array.from({ length: 8 }, (_, k) => `<path d="M50 50 C44 34 46 16 50 8 C54 16 56 34 50 50Z" fill="${col}" stroke="${shade(col, -0.35)}" stroke-width="1" transform="rotate(${k * 45 + (k % 2) * 10} 50 50)"/>`).join('');
    add(`poinsettia-${i}`, { en: ['Red', 'White', 'Pink', 'Gold'][i] + ' Poinsettia', zh: ['紅', '白', '粉', '金'][i] + '色聖誕紅', ja: ['赤', '白', 'ピンク', '金'][i] + 'のポインセチア' }, 'nature', ['poinsettia', 'flower', '聖誕紅'], [col],
      `<g transform="rotate(22 50 50)">${Array.from({ length: 5 }, (_, k) => `<path d="M50 50 C40 30 46 20 50 14 C54 20 60 30 50 50Z" fill="#1E6B47" transform="rotate(${k * 72} 50 50)"/>`).join('')}</g>${petals}<circle cx="50" cy="50" r="4" fill="#f3d23a"/><circle cx="45" cy="47" r="2" fill="#8ab33a"/><circle cx="55" cy="47" r="2" fill="#8ab33a"/><circle cx="50" cy="56" r="2" fill="#8ab33a"/>`);
  }
  for (const [i, sc] of [['#7b4f2a', 'Pinecone'], ['#a87545', 'Frosted Pinecone'], ['#d4a72c', 'Golden Pinecone']].entries()) {
    const scales = Array.from({ length: 7 }, (_, r) => Array.from({ length: 4 - Math.floor(Math.abs(r - 3) / 2) }, (_, c) => {
      const n = 4 - Math.floor(Math.abs(r - 3) / 2);
      const x = 50 + (c - (n - 1) / 2) * 13;
      const y = 24 + r * 10;
      return `<path d="M${x - 7} ${y} q7 12 14 0 q-7 -6 -14 0Z" fill="${shade(sc[0], (r % 2) * 0.1)}" stroke="${shade(sc[0], -0.45)}" stroke-width="1"/>` + (i === 1 ? `<path d="M${x - 6} ${y + 1} q6 3 12 0" stroke="#fff" stroke-width="2"/>` : '');
    }).join('')).join('');
    add(`pinecone-${i}`, { en: sc[1], zh: ['松果', '霜雪松果', '金色松果'][i], ja: ['松ぼっくり', '雪の松ぼっくり', '金の松ぼっくり'][i] }, 'nature', ['pinecone', '松果'], [sc[0]], `<rect x="47" y="8" width="6" height="14" fill="#5b3a1e"/>${scales}`);
  }
  add('mistletoe', { en: 'Mistletoe', zh: '槲寄生', ja: 'ヤドリギ' }, 'nature', ['mistletoe', '槲寄生'], ['#5f8f3a', '#f2eee4'],
    `<path d="M50 4 v26" stroke="#b3202a" stroke-width="3"/><path d="M40 28 C44 22 56 22 60 28 C56 30 44 30 40 28Z" fill="#b3202a"/>${[-50, -20, 20, 50].map((a) => `<ellipse cx="50" cy="56" rx="8" ry="24" fill="#5f8f3a" stroke="#3b5f22" transform="rotate(${a} 50 32)"/>`).join('')}<circle cx="46" cy="40" r="5" fill="#f2eee4" stroke="#ccc"/><circle cx="55" cy="42" r="5" fill="#f2eee4" stroke="#ccc"/><circle cx="50" cy="48" r="5" fill="#f2eee4" stroke="#ccc"/>`);
  add('wreath', { en: 'Wreath', zh: '聖誕花圈', ja: 'リース' }, 'nature', ['wreath', '花圈'], ['#1E6B47', '#c8102e'],
    Array.from({ length: 28 }, (_, k) => {
      const a = (k / 28) * Math.PI * 2;
      return `<ellipse cx="${50 + Math.cos(a) * 32}" cy="${50 + Math.sin(a) * 32}" rx="11" ry="5" fill="${k % 2 ? '#1E6B47' : '#2c8a5c'}" transform="rotate(${(a * 180) / Math.PI + 60} ${50 + Math.cos(a) * 32} ${50 + Math.sin(a) * 32})"/>`;
    }).join('') + [20, 95, 170, 250, 320].map((d) => `<circle cx="${50 + Math.cos((d * Math.PI) / 180) * 32}" cy="${50 + Math.sin((d * Math.PI) / 180) * 32}" r="4" fill="#c8102e"/>`).join('') + `<path d="M50 84 C38 74 30 82 38 90 C44 92 48 88 50 84Z M50 84 C62 74 70 82 62 90 C56 92 52 88 50 84Z" fill="#c8102e"/>`);
  add('mini-tree', { en: 'Tiny Fir', zh: '小樅樹', ja: 'ミニツリー' }, 'nature', ['tree', 'fir', '樹'], ['#1E6B47'],
    `<path d="M50 6 L80 44 H66 L88 74 H12 L34 44 H20Z" fill="#1E6B47" stroke="#0f3d28" stroke-width="2" stroke-linejoin="round"/><rect x="44" y="74" width="12" height="16" fill="#6b4423"/><path d="${starPath(50, 8, 7, 3)}" fill="#f3c63a"/>`);
  // Food
  const gingerFaces: Expr[] = ['happy', 'wow', 'smug', 'sleepy'];
  gingerFaces.forEach((ex, i) => {
    add(`gingerbread-${ex}`, { en: `Gingerbread (${ex})`, zh: ['開心', '驚訝', '得意', '睏睏'][i] + '薑餅人', ja: ['にこにこ', 'びっくり', 'どや顔', 'ねむい'][i] + 'ジンジャーマン' }, 'food', ['gingerbread', 'cookie', '薑餅人'], ['#b8743a'],
      `<path d="M50 8 C62 8 66 18 64 28 C76 26 88 30 86 38 C84 44 74 44 66 44 L70 70 C78 80 76 92 68 92 C62 92 56 84 50 76 C44 84 38 92 32 92 C24 92 22 80 30 70 L34 44 C26 44 16 44 14 38 C12 30 24 26 36 28 C34 18 38 8 50 8Z" fill="#b8743a" stroke="#7a4a20" stroke-width="2"/>` +
        owo(ex, 50, 22, { d: 7.5, s: 0.5, cheeks: false }).replaceAll('#2a1e17', '#3a2210') +
        `<circle cx="50" cy="44" r="3" fill="#c8102e"/><circle cx="50" cy="54" r="3" fill="#2a9d8f"/><path d="M18 36 q4 -3 8 0 M74 36 q4 -3 8 0 M28 84 q4 -3 8 0 M64 84 q4 -3 8 0" stroke="#fff" stroke-width="2" fill="none"/>`);
  });
  const cookies: [string, string, L3][] = [
    ['star', '#e4b878', { en: 'Star Cookie', zh: '星星餅乾', ja: '星クッキー' }],
    ['tree', '#7cbf8a', { en: 'Tree Cookie', zh: '聖誕樹餅乾', ja: 'ツリークッキー' }],
    ['round', '#f0c9a8', { en: 'Sprinkle Cookie', zh: '糖霜餅乾', ja: 'スプリンクルクッキー' }],
    ['heart', '#e9a1b4', { en: 'Heart Cookie', zh: '愛心餅乾', ja: 'ハートクッキー' }],
  ];
  for (const [k, col, nm] of cookies) {
    const shape = k === 'star' ? `<path d="${starPath(50, 52, 44, 22)}" fill="#c98a4b" stroke="#8a5a2a" stroke-width="2"/><path d="${starPath(50, 52, 36, 17)}" fill="${col}"/>` : k === 'tree' ? `<path d="M50 6 L84 50 H68 L92 88 H8 L32 50 H16Z" fill="#c98a4b" stroke="#8a5a2a" stroke-width="2"/><path d="M50 16 L76 50 H62 L82 82 H18 L38 50 H24Z" fill="${col}"/>` : k === 'heart' ? `<path d="${heartPath(50, 52, 42)}" fill="#c98a4b" stroke="#8a5a2a" stroke-width="2"/><path d="${heartPath(50, 52, 34)}" fill="${col}"/>` : `<circle cx="50" cy="50" r="42" fill="#c98a4b" stroke="#8a5a2a" stroke-width="2"/><circle cx="50" cy="50" r="34" fill="${col}"/>`;
    const r = rng(k.length * 31);
    const sprinkles = Array.from({ length: 14 }, () => `<rect x="${30 + r() * 40}" y="${34 + r() * 36}" width="6" height="2" rx="1" fill="${['#c8102e', '#2b5daa', '#f3c63a', '#fff', '#1E6B47'][Math.floor(r() * 5)]}" transform="rotate(${r() * 180} ${30 + r() * 40} ${34 + r() * 36})"/>`).join('');
    add(`cookie-${k}`, nm, 'food', ['cookie', '餅乾', k], [col, '#c98a4b'], shape + sprinkles);
  }
  for (const [i, col] of ['#c8102e', '#1E6B47', '#f2eee4', '#2b5daa'].entries()) {
    add(`cocoa-${i}`, { en: 'Cocoa Mug', zh: '熱可可', ja: 'ココア' }, 'food', ['cocoa', 'mug', 'drink', '熱可可'], [col],
      `<path d="M28 36 C20 20 34 18 32 6 M50 36 C42 22 56 18 54 8" stroke="#ccc" stroke-width="3" fill="none" opacity="0.7" stroke-linecap="round"/><rect x="18" y="36" width="54" height="54" rx="8" fill="${col}" stroke="${shade(col, -0.45)}" stroke-width="2"/><path d="M72 48 C90 48 90 76 72 76" stroke="${col}" stroke-width="8" fill="none"/><ellipse cx="45" cy="38" rx="25" ry="5" fill="#6b3b1f"/><circle cx="36" cy="36" r="5" fill="#fff"/><circle cx="46" cy="34" r="5" fill="#f9e9f0"/><circle cx="55" cy="37" r="4.5" fill="#fff"/>${i % 2 ? `<path d="${starPath(45, 64, 9, 4)}" fill="#fff" opacity="0.85"/>` : `<path d="${heartPath(45, 64, 8)}" fill="#fff" opacity="0.85"/>`}`);
  }
  add('pudding', { en: 'Christmas Pudding', zh: '聖誕布丁', ja: 'クリスマスプディング' }, 'food', ['pudding', 'dessert'], ['#4a2a1a', '#fff'],
    `<ellipse cx="50" cy="60" rx="38" ry="32" fill="#4a2a1a"/><path d="M14 52 C20 30 80 30 86 52 C80 46 74 58 66 50 C60 58 54 48 48 56 C42 48 34 58 28 50 C22 56 18 50 14 52Z" fill="#fbf4e4"/>${holly(0).replace('rotate(0 50 50)', 'translate(0 -22) scale(0.6) translate(33 30)')}<circle cx="34" cy="72" r="2.5" fill="#2a160c"/><circle cx="60" cy="78" r="2.5" fill="#2a160c"/><circle cx="70" cy="66" r="2" fill="#2a160c"/>`);
  // Text badges
  const words: [string, string, L3, string][] = [
    ['merry', 'Merry Christmas', { en: 'Merry Christmas', zh: 'Merry Christmas 字牌', ja: 'メリクリ英字' }, '#c8102e'],
    ['noel', 'Noël', { en: 'Noël', zh: 'Noël 字牌', ja: 'ノエル' }, '#1E6B47'],
    ['joy', 'JOY', { en: 'Joy', zh: 'JOY 字牌', ja: 'JOY' }, '#d4a72c'],
    ['hohoho', 'Ho Ho Ho', { en: 'Ho Ho Ho', zh: 'Ho Ho Ho', ja: 'ホーホーホー' }, '#c8102e'],
    ['zh-merry', '聖誕快樂', { en: 'Merry Christmas (zh)', zh: '聖誕快樂', ja: '聖誕快樂' }, '#b3202a'],
    ['ja-merry', 'メリークリスマス', { en: 'Merry Christmas (ja)', zh: '日文聖誕快樂', ja: 'メリークリスマス' }, '#2b5daa'],
    ['peace', 'Peace', { en: 'Peace', zh: 'Peace 和平', ja: 'ピース' }, '#2a9d8f'],
    ['love', 'Love', { en: 'Love', zh: 'Love 愛', ja: 'ラブ' }, '#e77fa6'],
    ['wish', 'Make a Wish', { en: 'Make a Wish', zh: '許個願', ja: '願いごと' }, '#6e4aa8'],
    ['newyear', 'Happy New Year', { en: 'Happy New Year', zh: '新年快樂', ja: 'ハッピーニューイヤー' }, '#d4a72c'],
  ];
  for (const [k, word, nm, col] of words) {
    const w = Math.max(120, word.length * (/[^\x00-\x7f]/.test(word) ? 22 : 14) + 30);
    add(`text-${k}`, nm, 'text', ['text', 'word', '文字', k], [col],
      `<rect x="3" y="8" width="${w - 6}" height="44" rx="22" fill="#fbf4e4" stroke="${col}" stroke-width="3"/><rect x="9" y="14" width="${w - 18}" height="32" rx="16" fill="none" stroke="${col}" stroke-width="1" stroke-dasharray="3 3"/><text x="${w / 2}" y="38" text-anchor="middle" font-family="'Arial Rounded MT Bold', 'Trebuchet MS', 'Microsoft JhengHei', sans-serif" font-size="20" font-weight="700" fill="${col}">${word}</text>`, w, 60);
  }
  // Sky
  add('moon-crescent', { en: 'Crescent Moon', zh: '彎月', ja: '三日月' }, 'sky', ['moon', '月亮'], ['#f6e7a8'], `<defs>${radial('g', '#f6e7a8')}</defs><path d="M62 10 C34 14 22 44 32 68 C42 90 70 96 88 82 C62 82 44 64 46 40 C48 26 54 16 62 10Z" fill="url(#g)"/>`);
  add('moon-full', { en: 'Full Moon', zh: '滿月', ja: '満月' }, 'sky', ['moon', '月亮'], ['#f3ecd2'], `<defs><radialGradient id="h"><stop offset="0.6" stop-color="#fff8d8" stop-opacity="0.5"/><stop offset="1" stop-color="#fff8d8" stop-opacity="0"/></radialGradient></defs><circle cx="50" cy="50" r="48" fill="url(#h)"/><circle cx="50" cy="50" r="30" fill="#f3ecd2"/><circle cx="42" cy="44" r="6" fill="#e2d8b4"/><circle cx="58" cy="58" r="4" fill="#e2d8b4"/><circle cx="56" cy="40" r="3" fill="#e2d8b4"/>`);
  for (let i = 0; i < 4; i++) {
    const r = rng(900 + i);
    const stars = Array.from({ length: 8 + i * 3 }, () => `<path d="${starPath(r() * 100, r() * 100, 2 + r() * 4, 1 + r())}" fill="${['#fff8d8', '#cfe6ff', '#f6e08a'][Math.floor(r() * 3)]}"/>`).join('');
    add(`starfield-${i + 1}`, { en: `Star Cluster ${i + 1}`, zh: `星群 ${i + 1}`, ja: `星くず ${i + 1}` }, 'sky', ['stars', 'night', '星空'], ['#fff8d8'], stars);
  }
  add('shooting-star', { en: 'Shooting Star', zh: '流星', ja: '流れ星' }, 'sky', ['comet', 'star', '流星'], ['#f6e08a'], `<defs>${linear('t', '#f6e08a', '#f6e08a00', false)}</defs><path d="M10 80 L70 30 L74 36 Z" fill="url(#t)" transform="rotate(180 42 55)"/><path d="${starPath(76, 26, 14, 6)}" fill="#f6e08a"/>`);
  add('santa-hat', { en: 'Santa Hat', zh: '聖誕帽', ja: 'サンタ帽' }, 'decor', ['hat', 'santa', '聖誕帽'], ['#c8102e', '#ffffff'], SANTA_HAT(48, 60, 1.6, -8));
  for (const [i, col] of ['#c8102e', '#2b5daa', '#1E6B47', '#e77fa6'].entries())
    add(`mitten-${i}`, { en: 'Mitten', zh: '手套', ja: 'ミトン' }, 'decor', ['mitten', 'glove', '手套'], [col],
      `<path d="M30 90 L30 40 C30 16 70 16 70 40 L70 52 C78 44 90 48 84 60 L70 76 L70 90Z" fill="${col}" stroke="${shade(col, -0.45)}" stroke-width="2"/><rect x="26" y="80" width="48" height="16" rx="5" fill="#f2eee4"/><path d="M38 40 h24 M38 50 h24 M38 60 h24" stroke="${shade(col, 0.4)}" stroke-width="3" stroke-dasharray="4 3"/>`);
  for (const [i, col] of ['#c8102e', '#2b5daa', '#d4a72c', '#1E6B47'].entries())
    add(`envelope-${i}`, { en: 'Letter to Santa', zh: '聖誕信封', ja: 'サンタへの手紙' }, 'decor', ['envelope', 'letter', '信封'], ['#fbf4e4', col],
      `<rect x="8" y="22" width="84" height="58" rx="4" fill="#fbf4e4" stroke="#c9b88c" stroke-width="2"/><path d="M8 24 L50 56 L92 24" fill="none" stroke="#c9b88c" stroke-width="2"/><circle cx="50" cy="56" r="8" fill="${col}"/><path d="${starPath(50, 56, 5, 2.2)}" fill="#fbf4e4"/><rect x="72" y="28" width="14" height="16" fill="${col}" opacity="0.8"/>`);
  return out;
}
