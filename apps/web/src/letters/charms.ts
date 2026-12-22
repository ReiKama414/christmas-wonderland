// Original hand-drawn style charms for wish trees (viewBox 0 0 100 100).
// Soft pastel fills, warm brown outline, rosy cheeks — drawn for this project.

export const INK = '#4a3428';
const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const S2 = `stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"`;

// House face style is "owo": big, wide-set eyes with the mouth tucked between them on nearly the same line.
const eyes = (cx: number, cy: number, d = 8, k = 1) =>
  [-d, d]
    .map(
      (x) =>
        `<ellipse cx="${cx + x}" cy="${cy}" rx="${3.4 * k}" ry="${3.9 * k}" fill="${INK}"/>`,
    )
    .join('');
const blush = (cx: number, cy: number, d = 13) =>
  `<ellipse cx="${cx - d}" cy="${cy}" rx="4.2" ry="2.6" fill="#ff8fa3" opacity=".55"/><ellipse cx="${cx + d}" cy="${cy}" rx="4.2" ry="2.6" fill="#ff8fa3" opacity=".55"/>`;
/** w-shaped mouth */
const wo = (cx: number, cy: number, k = 1) => `<path d="M${cx - 3.8 * k} ${cy}q${1.9 * k} ${4 * k} ${3.8 * k} 0q${1.9 * k} ${4 * k} ${3.8 * k} 0" fill="none" ${S2}/>`;
/** small rounded beak */
const beak = (cx: number, cy: number) => `<path d="M${cx - 4.5} ${cy}q4.5-3.6 9 0q-1.6 5.4-4.5 5.6q-2.9-.2-4.5-5.6z" fill="#f59a4a" ${S2}/>`;
const nose = (cx: number, cy: number, fill = INK) => `<ellipse cx="${cx}" cy="${cy}" rx="2.4" ry="1.6" fill="${fill}"/>`;
const face = (cx: number, cy: number, d = 8) => eyes(cx, cy, d + 2.5) + blush(cx, cy + 6, d + 8) + wo(cx, cy + 0.6);
const shine = (x: number, y: number, rx = 5, ry = 3, rot = -35) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".75" transform="rotate(${rot} ${x} ${y})"/>`;
export const heartPath = (cx: number, cy: number, s: number) =>
  `M${cx} ${cy + s * 0.9}C${cx - s * 1.5} ${cy - s * 0.1} ${cx - s * 0.65} ${cy - s * 1.15} ${cx} ${cy - s * 0.35}C${cx + s * 0.65} ${cy - s * 1.15} ${cx + s * 1.5} ${cy - s * 0.1} ${cx} ${cy + s * 0.9}Z`;
export const starPath = (cx: number, cy: number, R: number, r: number, n = 5, rot = -90) => {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    const rr = i % 2 ? r : R;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`;
  }
  return d + 'Z';
};

export interface Charm {
  id: string;
  name: [string, string, string]; // zh-TW, en, ja
  svg: string;
}

const C: Charm[] = [
  {
    id: 'cocoa',
    name: ['熱可可', 'Hot cocoa', 'ココア'],
    svg:
      `<path d="M38 24c-4-5 4-8 0-14M54 22c-4-5 4-8 0-14" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" opacity=".9"/>` +
      `<path d="M71 46c13-3 17 6 14 13s-9 9-15 7" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>` +
      `<path d="M71 46c13-3 17 6 14 13s-9 9-15 7" fill="none" stroke="#f3a0a0" stroke-width="4" stroke-linecap="round"/>` +
      `<path d="M20 40h54l-5 40a8 8 0 0 1-8 7H33a8 8 0 0 1-8-7z" fill="#f3a0a0" ${S}/>` +
      `<ellipse cx="47" cy="40" rx="27" ry="6.5" fill="#8a5a3c" ${S}/>` +
      `<rect x="33" y="31" width="11" height="10" rx="3" fill="#fff" ${S2} transform="rotate(-14 38 36)"/>` +
      `<rect x="48" y="30" width="11" height="10" rx="3" fill="#ffd6e0" ${S2} transform="rotate(12 53 35)"/>` +
      face(47, 60, 8),
  },
  {
    id: 'gingerbread',
    name: ['薑餅人', 'Gingerbread', 'ジンジャーマン'],
    svg:
      `<path d="M50 10a14 14 0 0 1 12 21h12a8 8 0 0 1 0 16h-9l7 27a8 8 0 0 1-15 5l-7-17-7 17a8 8 0 0 1-15-5l7-27h-9a8 8 0 0 1 0-16h12a14 14 0 0 1 12-21z" fill="#d79257" ${S}/>` +
      `<path d="M23 36q3 3 6 0M71 36q3 3 6 0M33 72q3 2 6-1M61 71q3 3 6 1" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>` +
      eyes(50, 22, 5) + `<path d="M46 28q4 3 8 0" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>` +
      `<circle cx="50" cy="44" r="2.8" fill="#e8546b"/><circle cx="50" cy="54" r="2.8" fill="#6cc3a0"/>` +
      `<path d="M40 37h20" stroke="#e8546b" stroke-width="3.4" stroke-linecap="round"/>`,
  },
  {
    id: 'snowman',
    name: ['雪人', 'Snowman', '雪だるま'],
    svg:
      `<circle cx="50" cy="66" r="22" fill="#fff" ${S}/>` +
      `<circle cx="50" cy="36" r="16" fill="#fff" ${S}/>` +
      `<path d="M35 47q15 8 30 0l2 7q-17 8-34 0z" fill="#e8546b" ${S2}/><path d="M58 52l4 14 7-3-4-12" fill="#e8546b" ${S2}/>` +
      `<path d="M34 26q16-16 32 0" fill="#6cc3a0" ${S}/><path d="M33 26h34" ${S}/><circle cx="50" cy="12" r="4" fill="#fff" ${S2}/>` +
      eyes(50, 35, 6) + `<path d="M50 39l8 2-8 2z" fill="#f59a4a" ${S2}/>` + blush(50, 41, 10) +
      `<circle cx="50" cy="62" r="2.5" fill="${INK}"/><circle cx="50" cy="72" r="2.5" fill="${INK}"/>`,
  },
  {
    id: 'candycane',
    name: ['拐杖糖', 'Candy cane', 'キャンディケーン'],
    svg:
      `<path d="M44 88V34a14 14 0 0 1 28 0v6" fill="none" stroke="${INK}" stroke-width="17" stroke-linecap="round"/>` +
      `<path d="M44 88V34a14 14 0 0 1 28 0v6" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round"/>` +
      `<path d="M44 88V34a14 14 0 0 1 28 0v6" fill="none" stroke="#e8546b" stroke-width="11" stroke-dasharray="6 7" />` +
      `<path d="M30 28q-6-2-8 3 6 3 8-3zM30 28q2-7 8-5-2 6-8 5z" fill="#6cc3a0" ${S2}/><circle cx="31" cy="29" r="3.5" fill="#e8546b" ${S2}/>`,
  },
  {
    id: 'bauble',
    name: ['紅彩球', 'Red bauble', '赤いボール'],
    svg:
      `<rect x="42" y="10" width="16" height="11" rx="3" fill="#f2c66d" ${S}/>` +
      `<circle cx="50" cy="56" r="34" fill="#ef6f7f" ${S}/>` +
      `<path d="M17 50q33 14 66 0" fill="none" stroke="#fff" stroke-width="5" opacity=".9"/><path d="M19 64q31 12 62 0" fill="none" stroke="#ffd4da" stroke-width="3"/>` +
      `<g fill="#fff">${[26, 40, 54, 68].map((x, i) => `<circle cx="${x + 2}" cy="${51 + (i % 2) * 3}" r="2.2"/>`).join('')}</g>` +
      shine(34, 36, 8, 4.5),
  },
  {
    id: 'mintball',
    name: ['薄荷彩球', 'Mint bauble', 'ミントのボール'],
    svg:
      `<rect x="42" y="10" width="16" height="11" rx="3" fill="#f2c66d" ${S}/>` +
      `<circle cx="50" cy="56" r="34" fill="#8fd8c0" ${S}/>` +
      `<path d="${starPath(50, 57, 13, 6)}" fill="#fff4c2" ${S2}/>` +
      `<g fill="#fff" opacity=".9"><circle cx="28" cy="66" r="3"/><circle cx="72" cy="44" r="2.4"/><circle cx="70" cy="72" r="3"/><circle cx="31" cy="42" r="2"/></g>` +
      shine(34, 36, 8, 4.5),
  },
  {
    id: 'bell',
    name: ['金鈴鐺', 'Golden bell', 'ゴールドベル'],
    svg:
      `<path d="M50 16c-18 0-24 16-24 30 0 12-6 20-12 24h72c-6-4-12-12-12-24 0-14-6-30-24-30z" fill="#f5c74e" ${S}/>` +
      `<circle cx="50" cy="78" r="7" fill="#f5c74e" ${S}/>` +
      `<path d="M38 18q-12-10-18 0 6 8 18 0zM62 18q12-10 18 0-6 8-18 0z" fill="#e8546b" ${S2}/><circle cx="50" cy="18" r="5" fill="#e8546b" ${S2}/>` +
      face(50, 46, 8) + shine(36, 32, 5, 3),
  },
  {
    id: 'star',
    name: ['小星星', 'Little star', 'お星さま'],
    svg: `<path d="${starPath(50, 54, 40, 19)}" fill="#ffd95c" ${S}/>` + face(50, 54, 7) + shine(40, 38, 4, 2.4),
  },
  {
    id: 'mitten',
    name: ['毛線手套', 'Mitten', '手ぶくろ'],
    svg:
      `<path d="M34 72V36a17 17 0 0 1 34 0v8l7-4a7 7 0 0 1 8 11l-15 14v7z" fill="#e8546b" ${S}/>` +
      `<rect x="28" y="70" width="46" height="16" rx="6" fill="#fff" ${S}/>` +
      `<g fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"><path d="M40 44l4 4 4-4 4 4 4-4 4 4"/><path d="M40 56l4 4 4-4 4 4 4-4 4 4"/></g>` +
      `<g fill="#ffd6e0"><circle cx="36" cy="78" r="2"/><circle cx="46" cy="78" r="2"/><circle cx="56" cy="78" r="2"/><circle cx="66" cy="78" r="2"/></g>`,
  },
  {
    id: 'stocking',
    name: ['聖誕襪', 'Stocking', 'くつした'],
    svg:
      `<path d="M38 24h30v38l-4 6c-6 10-16 18-28 18a12 12 0 0 1-2-24l4-2z" fill="#6cc3a0" ${S}/>` +
      `<rect x="34" y="12" width="38" height="16" rx="6" fill="#fff" ${S}/>` +
      `<path d="M38 40h30M38 50h30" stroke="#fff" stroke-width="3.5"/><path d="M28 72a11 11 0 0 0 8 13" fill="none" stroke="#e8546b" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="${heartPath(54, 60, 6)}" fill="#e8546b" ${S2}/>`,
  },
  {
    id: 'present',
    name: ['禮物盒', 'Present', 'プレゼント'],
    svg:
      `<rect x="18" y="40" width="64" height="46" rx="6" fill="#9ad7f0" ${S}/>` +
      `<rect x="14" y="30" width="72" height="16" rx="5" fill="#b8e4f6" ${S}/>` +
      `<path d="M44 30h12v56H44z" fill="#ff9fb4" ${S2}/>` +
      `<path d="M50 30C38 12 22 18 30 28q8 4 20 2zM50 30c12-18 28-12 20-2q-8 4-20 2z" fill="#ff9fb4" ${S}/>` +
      `<g fill="#fff" opacity=".8"><circle cx="28" cy="58" r="3"/><circle cx="70" cy="70" r="3"/><circle cx="32" cy="76" r="2"/></g>`,
  },
  {
    id: 'penguin',
    name: ['企鵝', 'Penguin', 'ペンギン'],
    svg:
      `<ellipse cx="50" cy="56" rx="28" ry="32" fill="#3f4a6b" ${S}/>` +
      `<path d="M50 34c-14 0-18 12-18 24 0 14 8 24 18 24s18-10 18-24c0-12-4-24-18-24z" fill="#fff" ${S2}/>` +
      eyes(50, 50, 10.5) + beak(50, 50) + blush(50, 57, 14) +
      `<path d="M28 60q-10 6-6 14M72 60q10 6 6 14" fill="none" ${S}/>` +
      `<path d="M31 33q19-26 38 0z" fill="#e8546b" ${S2}/><rect x="28" y="29" width="44" height="8" rx="4" fill="#fff" ${S2}/><circle cx="50" cy="10" r="5" fill="#fff" ${S2}/>` +
      `<path d="M38 86l-6 4h12zM62 86l6 4H56z" fill="#f59a4a" ${S2}/>`,
  },
  {
    id: 'polarbear',
    name: ['北極熊', 'Polar bear', 'しろくま'],
    svg:
      `<circle cx="28" cy="30" r="10" fill="#fff" ${S}/><circle cx="72" cy="30" r="10" fill="#fff" ${S}/><circle cx="28" cy="30" r="4.5" fill="#ffc9d3"/><circle cx="72" cy="30" r="4.5" fill="#ffc9d3"/>` +
      `<ellipse cx="50" cy="56" rx="34" ry="30" fill="#fff" ${S}/>` +
      eyes(50, 61, 15, 1.15) + blush(50, 69, 23) + nose(50, 59) + wo(50, 62),
  },
  {
    id: 'bunny',
    name: ['兔兔耳罩', 'Bunny muffs', 'うさぎ'],
    svg:
      `<path d="M36 36C30 8 40 4 44 30zM64 36C70 8 60 4 56 30z" fill="#fff" ${S}/><path d="M38 30c-3-14 2-16 4-2zM62 30c3-14-2-16-4-2z" fill="#ffc9d3"/>` +
      `<ellipse cx="50" cy="60" rx="30" ry="26" fill="#fff" ${S}/>` +
      `<path d="M21 52q29-26 58 0" fill="none" stroke="#e8546b" stroke-width="5" stroke-linecap="round"/>` +
      `<circle cx="22" cy="58" r="9" fill="#ff9fb4" ${S2}/><circle cx="78" cy="58" r="9" fill="#ff9fb4" ${S2}/>` +
      eyes(50, 64, 13, 1.1) + blush(50, 72, 19) + nose(50, 61.6, '#f2849a') + wo(50, 64.4),
  },
  {
    id: 'santacat',
    name: ['聖誕貓咪', 'Santa kitty', 'サンタねこ'],
    svg:
      `<path d="M24 46L22 22l18 12zM76 46l2-24-18 12z" fill="#f7c98b" ${S}/>` +
      `<ellipse cx="50" cy="60" rx="31" ry="26" fill="#f7c98b" ${S}/>` +
      `<path d="M40 40q2-6 4 0M48 38q2-6 4 0M56 40q2-6 4 0" fill="none" stroke="#e09a52" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M26 40q24-30 48 0z" fill="#e8546b" ${S}/><path d="M66 26q14-6 18 8" fill="none" stroke="${INK}" stroke-width="3"/><circle cx="84" cy="36" r="6" fill="#fff" ${S2}/>` +
      `<rect x="22" y="36" width="56" height="10" rx="5" fill="#fff" ${S2}/>` +
      eyes(50, 63, 14, 1.15) + blush(50, 71, 20) + nose(50, 60.8, '#f2849a') + wo(50, 63.6) +
      `<path d="M15 62l7 1M85 62l-7 1" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`,
  },
  {
    id: 'puppy',
    name: ['小狗', 'Puppy', 'こいぬ'],
    svg:
      `<path d="M24 32c-10 4-12 22-4 30 6-4 10-16 8-28zM76 32c10 4 12 22 4 30-6-4-10-16-8-28z" fill="#a9785a" ${S}/>` +
      `<ellipse cx="50" cy="56" rx="28" ry="27" fill="#f2dcc0" ${S}/>` +
      `<ellipse cx="64" cy="55" rx="9.5" ry="10" fill="#d9b48e"/><ellipse cx="50" cy="63" rx="9" ry="6.5" fill="#fff"/>` +
      eyes(50, 59, 13.5, 1.1) + blush(50, 67, 19) + nose(50, 57.4) + wo(50, 60.2) +
      `<path d="M30 80q20 8 40 0" fill="none" stroke="#6cc3a0" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="84" r="4" fill="#f5c74e" ${S2}/>`,
  },
  {
    id: 'reindeer',
    name: ['麋鹿', 'Reindeer', 'トナカイ'],
    svg:
      `<path d="M34 30c-6-8-4-16 0-20M34 22l-8-4M66 30c6-8 4-16 0-20M66 22l8-4" fill="none" stroke="#b07a4f" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M28 36q-12 0-14 8 10 4 16-2zM72 36q12 0 14 8-10 4-16-2z" fill="#c98f5f" ${S2}/>` +
      `<path d="M50 26c-18 0-24 14-24 28 0 18 10 32 24 32s24-14 24-32c0-14-6-28-24-28z" fill="#c98f5f" ${S}/>` +
      `<ellipse cx="50" cy="70" rx="13" ry="10" fill="#f2dcc0"/>` +
      `<circle cx="50" cy="64" r="6" fill="#ef5b6b" ${S2}/>` + eyes(50, 62, 13, 1.05) + blush(50, 70, 17.5) + wo(50, 70.5),
  },
  {
    id: 'santahat',
    name: ['聖誕帽', 'Santa hat', 'サンタぼうし'],
    svg:
      `<path d="M22 70C24 38 40 18 62 20c14 2 20 14 18 28-4-8-10-10-14-8 4 10 6 20 6 30z" fill="#e8546b" ${S}/>` +
      `<rect x="16" y="66" width="64" height="18" rx="9" fill="#fff" ${S}/>` +
      `<circle cx="80" cy="52" r="9" fill="#fff" ${S}/>` + shine(40, 40, 6, 3),
  },
  {
    id: 'cookie',
    name: ['糖霜餅乾', 'Iced cookie', 'アイシングクッキー'],
    svg:
      `<circle cx="50" cy="52" r="34" fill="#e3a868" ${S}/>` +
      `<path d="${starPath(50, 52, 24, 11)}" fill="#fff" ${S2}/>` +
      `<g fill="#ef6f7f"><circle cx="50" cy="52" r="3"/></g><g fill="#6cc3a0"><circle cx="30" cy="34" r="2"/><circle cx="74" cy="66" r="2"/></g><g fill="#f5c74e"><circle cx="72" cy="34" r="2"/><circle cx="28" cy="70" r="2"/></g>`,
  },
  {
    id: 'cake',
    name: ['草莓蛋糕', 'Strawberry cake', 'いちごケーキ'],
    svg:
      `<path d="M16 50l56-22 12 22z" fill="#fff6ea" ${S}/>` +
      `<path d="M16 50h68v30H16z" fill="#fff6ea" ${S}/><path d="M16 62h68" stroke="#ff9fb4" stroke-width="6"/><path d="M16 62h68" ${S2}/>` +
      `<path d="M16 50q8 6 17 0t17 0 17 0 17 0" fill="none" stroke="#fff" stroke-width="5"/><path d="M16 50q8 6 17 0t17 0 17 0 17 0" fill="none" ${S2}/>` +
      `<path d="M66 18c-8 0-11 8-8 14 3 4 13 4 16 0 3-6 0-14-8-14z" fill="#ef5b6b" ${S}/><path d="M60 18q6-6 12 0" fill="#6cc3a0" ${S2}/>` +
      `<g fill="#fff4c2"><circle cx="63" cy="24" r="1"/><circle cx="69" cy="25" r="1"/><circle cx="66" cy="29" r="1"/></g>`,
  },
  {
    id: 'tangerine',
    name: ['冬天的橘子', 'Tangerine', 'みかん'],
    svg:
      `<circle cx="50" cy="56" r="32" fill="#ffa24c" ${S}/>` +
      `<path d="M50 26q-2-8 4-12M50 26q10-12 22-6-6 12-22 6z" fill="#6cc3a0" ${S}/>` +
      `<g fill="#ffc07d"><circle cx="34" cy="70" r="1.6"/><circle cx="66" cy="72" r="1.6"/><circle cx="70" cy="48" r="1.6"/></g>` +
      face(50, 58, 9) + shine(36, 42, 6, 3.5),
  },
  {
    id: 'fishbread',
    name: ['鯛魚燒', 'Fish bread', 'たい焼き'],
    svg:
      `<path d="M16 54c8-18 28-26 48-20l10-12c4 10 2 18 0 22 6 4 8 10 8 14l10 10c-10 6-18 2-22-2-18 12-42 10-54-12z" fill="#e2a25a" ${S}/>` +
      `<path d="M40 40q4 8 0 16M52 38q4 10 0 20M64 40q4 8 0 16" fill="none" stroke="#c07a3a" stroke-width="2.6" stroke-linecap="round"/>` +
      `<circle cx="28" cy="50" r="3" fill="${INK}"/>` + `<ellipse cx="32" cy="60" rx="4" ry="2.4" fill="#ff8fa3" opacity=".6"/>` + `<path d="M18 58q4 2 6-1" fill="none" ${S2}/>` +
      `<path d="M66 18c2-6 10-6 10 0-2 4-6 5-10 0z" fill="#fff" opacity=".7"/>`,
  },
  {
    id: 'pinecone',
    name: ['松果', 'Pine cone', 'まつぼっくり'],
    svg:
      `<path d="M50 18c-20 8-26 34-20 50 4 10 12 16 20 16s16-6 20-16c6-16 0-42-20-50z" fill="#b07a4f" ${S}/>` +
      `<path d="M32 46q18 8 36 0M30 60q20 8 40 0M34 74q16 6 32 0M38 32q12 6 24 0" fill="none" stroke="#7d5234" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M40 16q-8-6-14 0 6 8 14 0zM60 16q8-6 14 0-6 8-14 0z" fill="#6cc3a0" ${S2}/><circle cx="50" cy="16" r="4" fill="#ef5b6b" ${S2}/>` +
      `<g fill="#fff"><circle cx="40" cy="40" r="2"/><circle cx="60" cy="54" r="2"/><circle cx="46" cy="68" r="2"/></g>`,
  },
  {
    id: 'holly',
    name: ['冬青', 'Holly', 'ひいらぎ'],
    svg:
      `<path d="M50 52C40 36 22 32 12 38l6 6-6 6 8 2-2 8c12 2 26-2 32-8z" fill="#5cb88a" ${S}/>` +
      `<path d="M50 52C60 36 78 32 88 38l-6 6 6 6-8 2 2 8c-12 2-26-2-32-8z" fill="#4aa87a" ${S}/>` +
      `<path d="M18 46q16-2 30 6M82 46q-16-2-30 6" fill="none" stroke="#2f7d56" stroke-width="2" stroke-linecap="round"/>` +
      `<circle cx="44" cy="60" r="9" fill="#ef5b6b" ${S}/><circle cx="58" cy="62" r="9" fill="#ef5b6b" ${S}/><circle cx="50" cy="72" r="9" fill="#ef5b6b" ${S}/>` +
      shine(41, 57, 2.5, 1.5) + shine(55, 59, 2.5, 1.5) + shine(47, 69, 2.5, 1.5),
  },
  {
    id: 'snowflake',
    name: ['雪花', 'Snowflake', '雪の結晶'],
    svg:
      `<g stroke="${INK}" stroke-width="10" stroke-linecap="round">${[0, 60, 120].map((r) => `<path d="M50 14v72" transform="rotate(${r} 50 50)"/>`).join('')}</g>` +
      `<g stroke="#bfe6ff" stroke-width="5" stroke-linecap="round">${[0, 60, 120].map((r) => `<path d="M50 14v72" transform="rotate(${r} 50 50)"/>`).join('')}</g>` +
      `<g fill="none" stroke="#bfe6ff" stroke-width="4" stroke-linecap="round">${[0, 60, 120, 180, 240, 300].map((r) => `<path d="M42 26l8 8 8-8" transform="rotate(${r} 50 50)"/>`).join('')}</g>` +
      `<circle cx="50" cy="50" r="12" fill="#fff" ${S}/>` + eyes(50, 49, 4) + `<path d="M48 54q2 2 4 0" fill="none" ${S2}/>`,
  },
  {
    id: 'heart',
    name: ['愛心', 'Heart', 'ハート'],
    svg: `<path d="${heartPath(50, 50, 28)}" fill="#ff8fa8" ${S}/>` + face(50, 50, 9) + shine(34, 36, 6, 3.5) + `<path d="${starPath(78, 22, 7, 3, 4, 0)}" fill="#ffd95c" ${S2}/>`,
  },
  {
    id: 'letter',
    name: ['小信封', 'Love letter', 'お手紙'],
    svg:
      `<rect x="14" y="28" width="72" height="50" rx="6" fill="#fff6ea" ${S}/>` +
      `<path d="M16 32l34 26 34-26" fill="none" ${S}/>` +
      `<path d="${heartPath(50, 56, 10)}" fill="#ef5b6b" ${S2}/>` +
      `<path d="M22 72h14M64 72h14" stroke="#e9d6bd" stroke-width="3" stroke-linecap="round"/>`,
  },
  {
    id: 'wreath',
    name: ['花圈', 'Wreath', 'リース'],
    svg:
      `<circle cx="50" cy="52" r="30" fill="none" stroke="${INK}" stroke-width="22"/><circle cx="50" cy="52" r="30" fill="none" stroke="#5cb88a" stroke-width="16"/>` +
      `<g fill="#3f9a6c">${Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return `<circle cx="${(50 + Math.cos(a) * 30).toFixed(1)}" cy="${(52 + Math.sin(a) * 30).toFixed(1)}" r="4"/>`; }).join('')}</g>` +
      `<g fill="#ef5b6b">${[0.3, 1.5, 2.6, 3.9, 5.2].map((a) => `<circle cx="${(50 + Math.cos(a) * 30).toFixed(1)}" cy="${(52 + Math.sin(a) * 30).toFixed(1)}" r="3.5" stroke="${INK}" stroke-width="1.6"/>`).join('')}</g>` +
      `<path d="M50 80c-12-12-24-4-16 4zM50 80c12-12 24-4 16 4z" fill="#ff9fb4" ${S2}/><circle cx="50" cy="80" r="4.5" fill="#ff9fb4" ${S2}/>`,
  },
  {
    id: 'moon',
    name: ['睡覺月亮', 'Sleepy moon', 'ねむり月'],
    svg:
      `<path d="M62 14a38 38 0 1 0 24 54A30 30 0 0 1 62 14z" fill="#ffe28a" ${S}/>` +
      `<path d="M36 50q4 4 8 0M52 56q4 4 8 0" fill="none" ${S2}/>` + `<ellipse cx="38" cy="60" rx="4" ry="2.4" fill="#ff8fa3" opacity=".55"/>` +
      `<path d="M44 66q4 3 8 0" fill="none" ${S2}/>` +
      `<path d="M14 30C22 20 30 22 34 28" fill="none" stroke="#9ad7f0" stroke-width="0"/>` +
      `<text x="70" y="32" font-family="Gaegu, sans-serif" font-weight="700" font-size="14" fill="#9ad7f0">z</text><text x="80" y="22" font-family="Gaegu, sans-serif" font-weight="700" font-size="10" fill="#9ad7f0">z</text>`,
  },
  {
    id: 'globe',
    name: ['雪花球', 'Snow globe', 'スノードーム'],
    svg:
      `<circle cx="50" cy="44" r="30" fill="#cfefff" ${S}/>` +
      `<path d="M50 24l14 26H36z" fill="#5cb88a" ${S2}/><path d="M50 34l10 20H40z" fill="#4aa87a" ${S2}/><rect x="47" y="54" width="6" height="6" fill="#a9785a"/>` +
      `<path d="M22 60q28 10 56 0" fill="#fff" ${S2}/>` +
      `<g fill="#fff"><circle cx="34" cy="32" r="2"/><circle cx="66" cy="28" r="2"/><circle cx="70" cy="44" r="1.6"/><circle cx="30" cy="48" r="1.6"/></g>` +
      `<path d="M24 70h52l6 16H18z" fill="#e8546b" ${S}/><path d="M30 78h40" stroke="#f5c74e" stroke-width="3" stroke-linecap="round"/>` + shine(36, 28, 6, 3),
  },
  {
    id: 'candle',
    name: ['蠟燭', 'Candle', 'キャンドル'],
    svg:
      `<ellipse cx="50" cy="20" rx="11" ry="12" fill="#ffd95c" opacity=".35"/>` +
      `<path d="M50 8c-6 8-8 12-4 18 2 3 6 3 8 0 4-6 2-10-4-18z" fill="#ffb347" ${S2}/><path d="M50 16c-2 4-2 6 0 8 2-2 2-4 0-8z" fill="#fff4c2"/>` +
      `<path d="M50 28v4" ${S2}/>` +
      `<rect x="34" y="32" width="32" height="48" rx="5" fill="#fff6ea" ${S}/>` +
      `<path d="M34 42q6 6 10 0v8q3 4 6 0v-8q6 6 16 0" fill="#ef5b6b" ${S2}/>` +
      `<ellipse cx="50" cy="84" rx="24" ry="6" fill="#f5c74e" ${S}/>`,
  },
  {
    id: 'teddy',
    name: ['小熊', 'Teddy', 'くまちゃん'],
    svg:
      `<circle cx="28" cy="30" r="11" fill="#c98f5f" ${S}/><circle cx="72" cy="30" r="11" fill="#c98f5f" ${S}/><circle cx="28" cy="30" r="5" fill="#f2dcc0"/><circle cx="72" cy="30" r="5" fill="#f2dcc0"/>` +
      `<circle cx="50" cy="54" r="30" fill="#c98f5f" ${S}/>` +
      `<ellipse cx="50" cy="61" rx="10" ry="7" fill="#f2dcc0"/>` +
      eyes(50, 58, 14, 1.15) + blush(50, 66, 20) + nose(50, 56.4) + wo(50, 59) +
      `<path d="M30 82q20-8 40 0l-4 8H34z" fill="#6cc3a0" ${S2}/>`,
  },
  {
    id: 'minitree',
    name: ['小小樹', 'Tiny tree', 'ちいさな木'],
    svg:
      `<path d="M50 10L30 40h10L24 62h12L18 84h64L64 62h12L60 40h10z" fill="#5cb88a" ${S}/>` +
      `<rect x="44" y="84" width="12" height="8" fill="#a9785a" ${S2}/>` +
      `<path d="${starPath(50, 12, 8, 3.5)}" fill="#ffd95c" ${S2}/>` +
      `<g stroke="${INK}" stroke-width="1.6"><circle cx="42" cy="48" r="3.4" fill="#ef5b6b"/><circle cx="58" cy="56" r="3.4" fill="#9ad7f0"/><circle cx="36" cy="74" r="3.4" fill="#ffd95c"/><circle cx="62" cy="76" r="3.4" fill="#ff9fb4"/><circle cx="50" cy="32" r="3" fill="#fff"/></g>`,
  },
  {
    id: 'ribbon',
    name: ['蝴蝶結', 'Ribbon bow', 'リボン'],
    svg:
      `<path d="M50 50C36 26 14 30 16 46c2 12 20 14 34 4zM50 50c14-24 36-20 34-4-2 12-20 14-34 4z" fill="#ff8fa8" ${S}/>` +
      `<path d="M44 54l-14 30 10-2 6 8 8-30zM56 54l14 30-10-2-6 8-8-30z" fill="#ff8fa8" ${S}/>` +
      `<rect x="42" y="42" width="16" height="16" rx="6" fill="#ff6f8f" ${S}/>` + shine(28, 40, 5, 3),
  },
  {
    id: 'chick',
    name: ['小雞', 'Chick', 'ひよこ'],
    svg:
      `<ellipse cx="50" cy="58" rx="30" ry="28" fill="#ffe27a" ${S}/>` +
      `<path d="M22 60q-8-2-8 6 6 2 10-2zM78 60q8-2 8 6-6 2-10-2z" fill="#ffd04a" ${S2}/>` +
      eyes(50, 58, 13, 1.1) + beak(50, 58) + blush(50, 66, 19) +
      `<path d="M34 36q14-28 32 0z" fill="#e8546b" ${S2}/><rect x="31" y="33" width="38" height="7" rx="3.5" fill="#fff" ${S2}/><circle cx="52" cy="14" r="4.5" fill="#fff" ${S2}/>`,
  },
];

export const CHARMS: Charm[] = C;
export const CHARM_MAP: Record<string, Charm> = Object.fromEntries(C.map((c) => [c.id, c]));

export function charmSvg(id: string | null | undefined, size = 100): string {
  const c = (id && CHARM_MAP[id]) || C[0];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">${c.svg}</svg>`;
}

export function charmName(id: string | null | undefined, locale: string): string {
  const c = (id && CHARM_MAP[id]) || C[0];
  return c.name[locale === 'en' ? 1 : locale === 'ja' ? 2 : 0];
}
