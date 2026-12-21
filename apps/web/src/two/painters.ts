// 2D tree & scene painters. Each theme draws with its own visual language (not a recolour):
// shapes, line quality, shading technique and ornaments differ per style. Output is SVG text so it
// renders identically in the Konva editor, exports and thumbnails.
import { THEMES_2D, heartPath, rng, shade, starPath, type Doc2D } from '@cw/shared';

type Tree = Doc2D['tree'];
type Bg = Doc2D['background'];
const f = (n: number) => n.toFixed(1);
const wrap = (w: number, h: number, body: string, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${extra}>${body}</svg>`;
export const themeOf = (id: string) => THEMES_2D.find((t) => t.id === id) ?? THEMES_2D[0];

/** Tree silhouette metrics shared by painters, light-string layout and ornament snapping. */
export function treeBox(tree: Tree, w: number, h: number) {
  const top = h * 0.07;
  const bottom = h * 0.86;
  const halfW = w * 0.44 * tree.width;
  const cx = w / 2;
  const halfAt = (y: number) => halfW * Math.max(0, Math.min(1, (y - top) / (bottom - top)));
  return { top, bottom, halfW, cx, halfAt, trunkH: h - bottom };
}

function tiersOf(tree: Tree, w: number, h: number) {
  const b = treeBox(tree, w, h);
  const n = Math.max(2, Math.min(7, Math.round(tree.tiers)));
  const out: { y0: number; y1: number; hw: number; i: number }[] = [];
  const span = b.bottom - b.top;
  for (let i = 0; i < n; i++) {
    const y1 = b.top + (span * (i + 1)) / n;
    const y0 = Math.max(b.top, y1 - (span / n) * 1.6);
    out.push({ y0: i === 0 ? b.top : y0, y1, hw: b.halfAt(y1) * (i === n - 1 ? 1 : 0.94 + 0.06 * (i / n)), i });
  }
  return { b, n, tiers: out };
}

// ---------------------------------------------------------------- tree styles
const TREES: Record<string, (tree: Tree, w: number, h: number, theme: ReturnType<typeof themeOf>) => string> = {
  scallop(tree, w, h, th) {
    const { b, tiers } = tiersOf(tree, w, h);
    let s = `<defs><pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="3" fill="#fff" opacity="0.55"/><circle cx="16" cy="16" r="2" fill="#fff" opacity="0.4"/></pattern></defs>`;
    s += trunk(b, w, h, '#c98a6b', '#8a3b5c', 0.09, 6);
    tiers.forEach(({ y0, y1, hw, i }) => {
      const col = i % 2 ? tree.colorA : tree.colorB;
      const n = Math.max(3, Math.round(hw / 26));
      let d = `M${f(b.cx)} ${f(y0)} L${f(b.cx + hw)} ${f(y1 - 14)}`;
      for (let k = 0; k < n; k++) {
        const x0 = b.cx + hw - (2 * hw * k) / n;
        const x1 = b.cx + hw - (2 * hw * (k + 1)) / n;
        d += ` Q${f((x0 + x1) / 2)} ${f(y1 + 18)} ${f(x1)} ${f(y1 - 14)}`;
      }
      d += 'Z';
      s += `<path d="${d}" fill="${col}" stroke="${th.palette.ink}" stroke-width="5" stroke-linejoin="round"/><path d="${d}" fill="url(#dots)"/>`;
      // lace trim
      for (let k = 0; k < n; k++) {
        const x = b.cx + hw - (2 * hw * (k + 0.5)) / n;
        s += `<circle cx="${f(x)}" cy="${f(y1 + 1)}" r="5" fill="#fff" stroke="${th.palette.ink}" stroke-width="2.5"/>`;
      }
    });
    // bow topper
    const ty = b.top - 6;
    s += `<g transform="translate(${f(b.cx)} ${f(ty)})" stroke="${th.palette.ink}" stroke-width="4" stroke-linejoin="round"><path d="M0 0 C-30 -34 -56 -6 -40 12 C-28 22 -10 10 0 0Z" fill="#ff5c93"/><path d="M0 0 C30 -34 56 -6 40 12 C28 22 10 10 0 0Z" fill="#ff5c93"/><path d="M-4 4 L-18 40 L-6 34 L0 44 L4 4Z" fill="#e8417c"/><path d="M4 4 L18 40 L6 34 L0 44Z" fill="#e8417c"/><circle r="9" fill="#ffb3cd"/></g>`;
    return s;
  },
  brush(tree, w, h, th) {
    const { b, tiers } = tiersOf(tree, w, h);
    const r = rng(7);
    const jit = (v: number) => v + (r() - 0.5) * 6;
    let s = `<defs><filter id="ink"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter><pattern id="tape" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="16" height="16" fill="${th.palette.accent}" opacity="0.25"/><rect width="7" height="16" fill="${th.palette.accent}" opacity="0.35"/></pattern></defs>`;
    s += `<g filter="url(#ink)">`;
    s += `<path d="M${f(b.cx - 14)} ${f(b.bottom - 6)} L${f(b.cx - 16)} ${f(h - 8)} L${f(b.cx + 17)} ${f(h - 6)} L${f(b.cx + 13)} ${f(b.bottom - 6)}Z" fill="#8b6a4a" stroke="${th.palette.ink}" stroke-width="4"/>`;
    tiers
      .slice()
      .reverse()
      .forEach(({ y0, y1, hw, i }) => {
        const col = i % 2 ? tree.colorA : tree.colorB;
        const d = `M${f(jit(b.cx))} ${f(jit(y0))} C${f(b.cx + hw * 0.3)} ${f(y0 + (y1 - y0) * 0.4)} ${f(b.cx + hw * 0.8)} ${f(y1 - 20)} ${f(jit(b.cx + hw))} ${f(jit(y1))} C${f(b.cx + hw * 0.3)} ${f(y1 + 10)} ${f(b.cx - hw * 0.3)} ${f(y1 - 6)} ${f(jit(b.cx - hw))} ${f(jit(y1))} C${f(b.cx - hw * 0.8)} ${f(y1 - 20)} ${f(b.cx - hw * 0.3)} ${f(y0 + (y1 - y0) * 0.4)} ${f(b.cx)} ${f(y0)}Z`;
        s += `<path d="${d}" fill="${col}" opacity="0.92"/><path d="${d}" fill="none" stroke="${th.palette.ink}" stroke-width="3.5" stroke-linecap="round"/>`;
        // dry-brush hatching
        for (let k = 0; k < 5; k++) {
          const yy = y0 + (y1 - y0) * (0.35 + k * 0.12);
          const hwk = b.halfAt(yy) * 0.7;
          s += `<path d="M${f(b.cx - hwk * r())} ${f(yy)} q${f(hwk * 0.4)} ${f(-4 + r() * 8)} ${f(hwk * 0.8)} 0" stroke="${shade(col, -0.35)}" stroke-width="2" fill="none" opacity="0.6" stroke-linecap="round"/>`;
        }
      });
    s += `</g>`;
    // washi tape garland
    tiers.forEach(({ y1, hw }, i) => {
      if (i === tiers.length - 1) return;
      s += `<path d="M${f(b.cx - hw * 0.8)} ${f(y1 - 14)} Q${f(b.cx)} ${f(y1 + 8)} ${f(b.cx + hw * 0.8)} ${f(y1 - 22)}" stroke="url(#tape)" stroke-width="12" fill="none" stroke-linecap="butt"/>`;
    });
    // hanko-stamp star
    s += `<g transform="translate(${f(b.cx)} ${f(b.top - 4)}) rotate(-6)"><rect x="-26" y="-26" width="52" height="52" rx="8" fill="${th.palette.accent}"/><path d="${starPath(0, 2, 18, 8)}" fill="${th.palette.paper}"/></g>`;
    return s;
  },
  retroTiers(tree, w, h, th) {
    const { b, tiers } = tiersOf(tree, w, h);
    let s = `<defs><pattern id="half" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="2.2" fill="${th.palette.ink}" opacity="0.35"/></pattern></defs>`;
    s += trunk(b, w, h, '#a5683a', th.palette.ink, 0.07, 4);
    tiers.forEach(({ y0, y1, hw, i }) => {
      const tri = `M${f(b.cx)} ${f(y0)} L${f(b.cx + hw)} ${f(y1)} L${f(b.cx - hw)} ${f(y1)}Z`;
      // misregistered print: offset accent outline behind
      s += `<path d="${tri}" transform="translate(6 4)" fill="${th.palette.accent}" opacity="0.85"/>`;
      s += `<path d="${tri}" fill="${i % 2 ? tree.colorA : tree.colorB}"/>`;
      s += `<path d="M${f(b.cx)} ${f(y0)} L${f(b.cx + hw)} ${f(y1)} L${f(b.cx)} ${f(y1)}Z" fill="url(#half)"/>`;
      s += `<path d="${tri}" fill="none" stroke="${th.palette.ink}" stroke-width="4" stroke-linejoin="round"/>`;
    });
    // starburst topper
    s += `<g transform="translate(${f(b.cx)} ${f(b.top)})"><path d="${starPath(0, 0, 44, 14, 8)}" fill="#f2b134" stroke="${th.palette.ink}" stroke-width="4" stroke-linejoin="round"/><circle r="8" fill="${th.palette.paper}" stroke="${th.palette.ink}" stroke-width="3"/></g>`;
    return s;
  },
  crystal(tree, w, h, th) {
    const { b, tiers } = tiersOf(tree, w, h);
    let s = `<defs><filter id="glow"><feGaussianBlur stdDeviation="10"/></filter></defs>`;
    s += `<path d="M${f(b.cx)} ${f(b.top)} L${f(b.cx + b.halfW)} ${f(b.bottom)} L${f(b.cx - b.halfW)} ${f(b.bottom)}Z" fill="${tree.colorB}" opacity="0.45" filter="url(#glow)"/>`;
    s += `<rect x="${f(b.cx - 12)}" y="${f(b.bottom - 4)}" width="24" height="${f(h - b.bottom - 6)}" fill="#6a5acd" opacity="0.8"/>`;
    const r = rng(11);
    tiers.forEach(({ y0, y1, hw }) => {
      // facet the tier into triangles of alternating lightness
      const cols = 6;
      for (let k = 0; k < cols; k++) {
        const xa = b.cx - hw + (2 * hw * k) / cols;
        const xb = b.cx - hw + (2 * hw * (k + 1)) / cols;
        const apex = b.cx + (r() - 0.5) * hw * 0.3;
        const ay = y0 + (y1 - y0) * (0.05 + r() * 0.15);
        const c = k % 2 ? tree.colorA : tree.colorB;
        s += `<path d="M${f(apex)} ${f(ay)} L${f(xb)} ${f(y1)} L${f(xa)} ${f(y1)}Z" fill="${shade(c, -0.15 + r() * 0.4)}" opacity="0.88" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1.5"/>`;
      }
      s += `<path d="M${f(b.cx)} ${f(y0)} L${f(b.cx + hw)} ${f(y1)} L${f(b.cx - hw)} ${f(y1)}Z" fill="none" stroke="#ffffff" stroke-width="2.5" opacity="0.75"/>`;
    });
    s += `<g transform="translate(${f(b.cx)} ${f(b.top)})"><circle r="40" fill="${th.palette.accent}" opacity="0.35" filter="url(#glow)"/><path d="M0 -38 L8 -8 L38 0 L8 8 L0 38 L-8 8 L-38 0 L-8 -8Z" fill="#fff"/></g>`;
    return s;
  },
  gothicSpire(tree, w, h, th) {
    const b = treeBox({ ...tree, width: tree.width * 0.8 }, w, h);
    const r = rng(13);
    let s = `<defs><linearGradient id="gth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tree.colorB}"/><stop offset="1" stop-color="${tree.colorA}"/></linearGradient></defs>`;
    s += `<path d="M${f(b.cx - 8)} ${f(b.bottom - 10)} L${f(b.cx - 14)} ${f(h - 6)} L${f(b.cx + 14)} ${f(h - 6)} L${f(b.cx + 8)} ${f(b.bottom - 10)}Z" fill="#1a1012"/>`;
    // jagged thorny silhouette
    let left = '',
      right = '';
    const steps = 18 + Math.round(tree.tiers * 2);
    for (let i = 0; i <= steps; i++) {
      const y = b.top + ((b.bottom - b.top) * i) / steps;
      const hw = b.halfAt(y) * (i % 2 ? 0.62 : 1.05) * (0.92 + r() * 0.16);
      right += ` L${f(b.cx + hw)} ${f(y + (i % 2 ? -6 : 6))}`;
      left = ` L${f(b.cx - hw)} ${f(y + (i % 2 ? -6 : 6))}` + left;
    }
    s += `<path d="M${f(b.cx)} ${f(b.top - 40)}${right}${left}Z" fill="url(#gth)" stroke="${th.palette.accent}" stroke-width="2" stroke-opacity="0.6"/>`;
    // thorns & drips
    for (let i = 0; i < 26; i++) {
      const y = b.top + 30 + r() * (b.bottom - b.top - 40);
      const side = r() > 0.5 ? 1 : -1;
      const x = b.cx + side * b.halfAt(y) * (0.3 + r() * 0.5);
      s += `<path d="M${f(x)} ${f(y)} l${f(side * 10)} ${f(-4)} l${f(-side * 6)} 6Z" fill="#0b070a"/>`;
    }
    // crimson rose topper
    s += `<g transform="translate(${f(b.cx)} ${f(b.top - 40)})"><circle r="20" fill="${th.palette.accent}"/><path d="M-12 -2 Q0 -18 12 -2 Q0 10 -12 -2Z" fill="#7a0b1e"/><path d="M-6 4 Q0 -8 6 4" stroke="#3a0612" stroke-width="2.5" fill="none"/><path d="M-16 14 Q-28 24 -20 34 M16 14 Q28 24 20 34" stroke="#1f3a1f" stroke-width="4" fill="none"/></g>`;
    return s;
  },
  pixel(tree, w, h, th) {
    const b = treeBox(tree, w, h);
    const px = Math.max(8, Math.round(w / 48));
    let s = '';
    const rows = Math.floor((b.bottom - b.top) / px);
    const n = Math.max(2, Math.round(tree.tiers));
    const r = rng(17);
    for (let row = 0; row < rows; row++) {
      const y = b.top + row * px;
      // stepped tiers: within each tier width grows, then resets narrower
      const tier = Math.floor((row / rows) * n);
      const local = (row / rows) * n - tier;
      const hw = Math.round((b.halfW * (0.3 + 0.7 * ((tier + local) / n)) * (0.55 + 0.45 * local)) / px);
      for (let k = -hw; k < hw; k++) {
        const edge = k === -hw || k === hw - 1;
        const col = edge ? th.palette.ink : (k + row) % 7 === 0 ? tree.colorB : tree.colorA;
        s += `<rect x="${b.cx + k * px}" y="${f(y)}" width="${px + 0.5}" height="${px + 0.5}" fill="${col}"/>`;
        if (!edge && r() < 0.035) s += `<rect x="${b.cx + k * px}" y="${f(y)}" width="${px}" height="${px}" fill="${['#ff3b3b', '#ffcc00', '#3bd1ff'][Math.floor(r() * 3)]}"/>`;
      }
    }
    for (let k = -2; k < 2; k++) for (let rr = 0; rr < Math.floor((h - b.bottom) / px) - 1; rr++) s += `<rect x="${b.cx + k * px}" y="${f(b.bottom + rr * px)}" width="${px + 0.5}" height="${px + 0.5}" fill="${k === -2 || k === 1 ? '#5a3418' : '#8a5a2b'}"/>`;
    const star = ['..y..', '.yyy.', 'yyyyy', '.y.y.'];
    star.forEach((row, ry) => [...row].forEach((c, rx) => c === 'y' && (s += `<rect x="${b.cx + (rx - 2.5) * px}" y="${f(b.top - (5 - ry) * px)}" width="${px + 0.5}" height="${px + 0.5}" fill="${th.palette.accent}"/>`)));
    return s;
  },
  layeredFir(tree, w, h, th) {
    const { b, tiers } = tiersOf(tree, w, h);
    const r = rng(19);
    let s = trunk(b, w, h, '#6b4a2f', th.palette.ink, 0.06, 3);
    tiers.forEach(({ y0, y1, hw, i }) => {
      const col = i % 2 ? tree.colorA : tree.colorB;
      // feathery drooping layer: many curved branch strokes
      let d = `M${f(b.cx)} ${f(y0)}`;
      const n = 9;
      for (let k = 0; k <= n; k++) {
        const x = b.cx + hw - (2 * hw * k) / n;
        const y = y1 - Math.abs(k - n / 2) * 2 + (k % 2 ? 10 : -4);
        d += ` L${f(x)} ${f(y)}`;
      }
      d += 'Z';
      s += `<path d="${d}" fill="${col}" stroke="${shade(col, -0.4)}" stroke-width="3" stroke-linejoin="round"/>`;
      for (let k = 0; k < 14; k++) {
        const yy = y0 + (y1 - y0) * (0.25 + r() * 0.7);
        const side = r() > 0.5 ? 1 : -1;
        const x0 = b.cx + side * r() * b.halfAt(yy) * 0.2;
        const x1 = b.cx + side * b.halfAt(yy) * (0.5 + r() * 0.4);
        s += `<path d="M${f(x0)} ${f(yy - 10)} Q${f((x0 + x1) / 2)} ${f(yy - 14)} ${f(x1)} ${f(yy + 4)}" stroke="${shade(col, 0.25)}" stroke-width="2" fill="none" opacity="0.7"/>`;
      }
    });
    // toadstools at the base
    [-1, 1].forEach((side, i) => {
      const x = b.cx + side * (b.halfW * 0.75);
      const y = h - 14;
      s += `<rect x="${f(x - 5)}" y="${f(y - 22)}" width="10" height="22" rx="4" fill="#f3efe4" stroke="${th.palette.ink}" stroke-width="2"/><path d="M${f(x - 20)} ${f(y - 20)} Q${f(x)} ${f(y - 52 - i * 6)} ${f(x + 20)} ${f(y - 20)}Z" fill="${th.palette.accent}" stroke="${th.palette.ink}" stroke-width="2.5"/><circle cx="${f(x - 6)}" cy="${f(y - 32)}" r="3" fill="#fff"/><circle cx="${f(x + 7)}" cy="${f(y - 28)}" r="2.5" fill="#fff"/>`;
    });
    s += `<path d="${starPath(b.cx, b.top - 4, 30, 13)}" fill="#ffd27a" stroke="${th.palette.ink}" stroke-width="3" stroke-linejoin="round"/>`;
    return s;
  },
  catTower(tree, w, h, th) {
    const { b, tiers } = tiersOf(tree, w, h);
    let s = trunk(b, w, h, '#b7895f', th.palette.ink, 0.1, 6);
    // sisal rope stripes on trunk
    for (let y = b.bottom; y < h - 12; y += 9) s += `<line x1="${f(b.cx - w * 0.05)}" y1="${f(y)}" x2="${f(b.cx + w * 0.05)}" y2="${f(y + 4)}" stroke="#8a6440" stroke-width="2.5"/>`;
    tiers.forEach(({ y0, y1, hw, i }) => {
      const col = i % 2 ? tree.colorA : tree.colorB;
      // rounded tiers with two cat ears on the top tier
      const d = `M${f(b.cx)} ${f(y0)} C${f(b.cx + hw * 0.4)} ${f(y0 + 10)} ${f(b.cx + hw)} ${f(y1 - 40)} ${f(b.cx + hw)} ${f(y1 - 10)} Q${f(b.cx + hw)} ${f(y1 + 4)} ${f(b.cx + hw - 16)} ${f(y1 + 4)} L${f(b.cx - hw + 16)} ${f(y1 + 4)} Q${f(b.cx - hw)} ${f(y1 + 4)} ${f(b.cx - hw)} ${f(y1 - 10)} C${f(b.cx - hw)} ${f(y1 - 40)} ${f(b.cx - hw * 0.4)} ${f(y0 + 10)} ${f(b.cx)} ${f(y0)}Z`;
      s += `<path d="${d}" fill="${col}" stroke="${th.palette.ink}" stroke-width="4"/>`;
      // paw prints
      const px = b.cx + (i % 2 ? -1 : 1) * hw * 0.45;
      const py = y1 - 22;
      s += `<g fill="${shade(col, 0.35)}"><ellipse cx="${f(px)}" cy="${f(py)}" rx="7" ry="6"/><circle cx="${f(px - 8)}" cy="${f(py - 8)}" r="3"/><circle cx="${f(px)}" cy="${f(py - 11)}" r="3"/><circle cx="${f(px + 8)}" cy="${f(py - 8)}" r="3"/></g>`;
    });
    // cat-face topper
    const tx = b.cx,
      ty = b.top - 8;
    s += `<g transform="translate(${f(tx)} ${f(ty)})" stroke="${th.palette.ink}" stroke-width="3.5" stroke-linejoin="round"><path d="M-30 6 L-26 -30 L-8 -16 L8 -16 L26 -30 L30 6 Q30 28 0 28 Q-30 28 -30 6Z" fill="${th.palette.accent}"/><g stroke="none"><ellipse cx="-14" cy="5" rx="4.6" ry="5.2" fill="${th.palette.ink}"/><ellipse cx="14" cy="5" rx="4.6" ry="5.2" fill="${th.palette.ink}"/></g><path d="M-5 6 q2.5 5 5 0 q2.5 5 5 0" fill="none" stroke-width="2.4" stroke-linecap="round"/><path d="M-36 12 L-16 12 M-36 18 L-16 15 M36 12 L16 12 M36 18 L16 15" stroke-width="2"/></g>`;
    return s;
  },
  snowyFir(tree, w, h, th) {
    const { b, tiers } = tiersOf(tree, w, h);
    let s = trunk(b, w, h, '#6b4a33', th.palette.ink, 0.06, 2);
    tiers.forEach(({ y0, y1, hw, i }) => {
      const col = i % 2 ? tree.colorA : tree.colorB;
      s += `<path d="M${f(b.cx)} ${f(y0)} L${f(b.cx + hw)} ${f(y1)} Q${f(b.cx)} ${f(y1 - 16)} ${f(b.cx - hw)} ${f(y1)}Z" fill="${col}" stroke="${shade(col, -0.35)}" stroke-width="2.5"/>`;
      // snow cap along the lower edge, lumpy
      let d = `M${f(b.cx - hw)} ${f(y1)}`;
      const n = 7;
      for (let k = 1; k <= n; k++) {
        const x = b.cx - hw + (2 * hw * k) / n;
        d += ` Q${f(x - hw / n)} ${f(y1 - 20 - (k % 2) * 6)} ${f(x)} ${f(y1 - (k === n ? 0 : 6))}`;
      }
      d += ` Q${f(b.cx)} ${f(y1 - 26)} ${f(b.cx - hw)} ${f(y1)}Z`;
      s += `<path d="${d}" fill="#ffffff" stroke="#c9dbe9" stroke-width="2"/>`;
      // snow on tier top
      s += `<path d="M${f(b.cx - (y1 - y0) * 0.18)} ${f(y0 + (y1 - y0) * 0.3)} L${f(b.cx)} ${f(y0)} L${f(b.cx + (y1 - y0) * 0.18)} ${f(y0 + (y1 - y0) * 0.3)} Q${f(b.cx)} ${f(y0 + (y1 - y0) * 0.22)} ${f(b.cx - (y1 - y0) * 0.18)} ${f(y0 + (y1 - y0) * 0.3)}Z" fill="#fff"/>`;
    });
    s += `<path d="${starPath(b.cx, b.top - 4, 28, 12)}" fill="${th.palette.accent}" stroke="#7a0a1c" stroke-width="3"/>`;
    return s;
  },
  lineArt(tree, w, h, th) {
    const { b, tiers } = tiersOf(tree, w, h);
    let d = `M${f(b.cx)} ${f(b.top)}`;
    tiers.forEach(({ y1, hw }, i) => {
      const yy = y1;
      d += ` L${f(b.cx + hw)} ${f(yy)} L${f(b.cx + hw * 0.35)} ${f(yy)}`;
      if (i < tiers.length - 1) d += ` L${f(b.cx + hw * 0.62)} ${f(yy + 1)}`;
    });
    let back = '';
    tiers
      .slice()
      .reverse()
      .forEach(({ y1, hw }, i) => {
        back += ` L${f(b.cx - hw * 0.35)} ${f(y1)} L${f(b.cx - hw)} ${f(y1)}`;
        if (i < tiers.length - 1) back += ` L${f(b.cx - hw * 0.35)} ${f(y1 - 1)}`;
      });
    let s = `<path d="${d} L${f(b.cx + 10)} ${f(b.bottom)} L${f(b.cx + 10)} ${f(h - 10)} L${f(b.cx - 10)} ${f(h - 10)} L${f(b.cx - 10)} ${f(b.bottom)}${back} Z" fill="none" stroke="${tree.colorA}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    s += `<circle cx="${f(b.cx)}" cy="${f(b.top - 14)}" r="9" fill="${th.palette.accent}"/>`;
    return s;
  },
  candySwirl(tree, w, h, th) {
    const b = treeBox(tree, w, h);
    let s = `<defs><clipPath id="cone"><path d="M${f(b.cx)} ${f(b.top)} Q${f(b.cx + b.halfW * 0.7)} ${f(b.bottom - (b.bottom - b.top) * 0.4)} ${f(b.cx + b.halfW)} ${f(b.bottom)} Q${f(b.cx)} ${f(b.bottom + 24)} ${f(b.cx - b.halfW)} ${f(b.bottom)} Q${f(b.cx - b.halfW * 0.7)} ${f(b.bottom - (b.bottom - b.top) * 0.4)} ${f(b.cx)} ${f(b.top)}Z"/></clipPath></defs>`;
    s += `<rect x="${f(b.cx - 10)}" y="${f(b.bottom)}" width="20" height="${f(h - b.bottom - 8)}" rx="8" fill="#fff" stroke="${th.palette.ink}" stroke-width="3"/>`;
    s += `<g clip-path="url(#cone)"><rect x="0" y="0" width="${w}" height="${h}" fill="${tree.colorA}"/>`;
    const bands = 6 + Math.round(tree.tiers);
    for (let i = -bands; i < bands * 2; i++) {
      const y = b.top + (i * (b.bottom - b.top)) / bands;
      s += `<path d="M${f(b.cx - b.halfW - 20)} ${f(y + 60)} Q${f(b.cx)} ${f(y - 10)} ${f(b.cx + b.halfW + 20)} ${f(y + 40)} L${f(b.cx + b.halfW + 20)} ${f(y + 58)} Q${f(b.cx)} ${f(y + 8)} ${f(b.cx - b.halfW - 20)} ${f(y + 78)}Z" fill="${i % 2 ? tree.colorB : '#ffffff'}"/>`;
    }
    s += `</g><path d="M${f(b.cx)} ${f(b.top)} Q${f(b.cx + b.halfW * 0.7)} ${f(b.bottom - (b.bottom - b.top) * 0.4)} ${f(b.cx + b.halfW)} ${f(b.bottom)} Q${f(b.cx)} ${f(b.bottom + 24)} ${f(b.cx - b.halfW)} ${f(b.bottom)} Q${f(b.cx - b.halfW * 0.7)} ${f(b.bottom - (b.bottom - b.top) * 0.4)} ${f(b.cx)} ${f(b.top)}Z" fill="none" stroke="${th.palette.ink}" stroke-width="4"/>`;
    // gumdrops along the hem
    for (let k = 0; k < 7; k++) {
      const x = b.cx - b.halfW * 0.85 + (b.halfW * 1.7 * k) / 6;
      s += `<path d="M${f(x - 11)} ${f(b.bottom + 8)} Q${f(x)} ${f(b.bottom - 18)} ${f(x + 11)} ${f(b.bottom + 8)}Z" fill="${['#ff4f7b', '#ffe066', '#8fc7ff', '#7ed6a7'][k % 4]}" stroke="${th.palette.ink}" stroke-width="2.5"/>`;
    }
    // lollipop topper
    s += `<line x1="${f(b.cx)}" y1="${f(b.top)}" x2="${f(b.cx)}" y2="${f(b.top - 30)}" stroke="#fff" stroke-width="5"/><g transform="translate(${f(b.cx)} ${f(b.top - 52)})"><circle r="24" fill="#fff" stroke="${th.palette.ink}" stroke-width="3"/><path d="M0 0 m-16 0 a16 16 0 1 1 16 16 a10 10 0 1 1 -10 -10 a5 5 0 1 1 5 5" fill="none" stroke="${th.palette.accent}" stroke-width="5"/></g>`;
    return s;
  },
  constellation(tree, w, h, th) {
    const { b, tiers } = tiersOf(tree, w, h);
    const r = rng(23);
    const pts: [number, number][] = [[b.cx, b.top]];
    tiers.forEach(({ y1, hw }) => {
      pts.push([b.cx + hw, y1], [b.cx + hw * 0.3, y1 - 12], [b.cx - hw * 0.3, y1 - 8], [b.cx - hw, y1]);
    });
    let s = `<defs><filter id="sg"><feGaussianBlur stdDeviation="4"/></filter></defs>`;
    // silhouette lines
    let d = `M${f(b.cx)} ${f(b.top)}`;
    tiers.forEach(({ y1, hw }) => (d += ` L${f(b.cx + hw)} ${f(y1)} L${f(b.cx + hw * 0.3)} ${f(y1 - 12)}`));
    s += `<path d="${d}" fill="none" stroke="${tree.colorB}" stroke-width="1.6" stroke-dasharray="2 6" opacity="0.8"/>`;
    let d2 = `M${f(b.cx)} ${f(b.top)}`;
    tiers.forEach(({ y1, hw }) => (d2 += ` L${f(b.cx - hw)} ${f(y1)} L${f(b.cx - hw * 0.3)} ${f(y1 - 8)}`));
    s += `<path d="${d2}" fill="none" stroke="${tree.colorB}" stroke-width="1.6" stroke-dasharray="2 6" opacity="0.8"/>`;
    // inner star dust
    for (let i = 0; i < 90; i++) {
      const y = b.top + r() * (b.bottom - b.top);
      const x = b.cx + (r() * 2 - 1) * b.halfAt(y);
      const rr = 0.8 + r() * 2.2;
      s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rr)}" fill="${r() > 0.5 ? tree.colorA : '#ffffff'}" opacity="${f(0.4 + r() * 0.6)}"/>`;
    }
    pts.forEach(([x, y], i) => {
      const big = i === 0 ? 0 : 5 + r() * 4;
      if (i) s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(big * 1.8)}" fill="${tree.colorA}" opacity="0.4" filter="url(#sg)"/><path d="${starPath(x, y, big, big * 0.4, 4, 0)}" fill="#fff"/>`;
    });
    s += `<line x1="${f(b.cx)}" y1="${f(b.bottom)}" x2="${f(b.cx)}" y2="${f(h - 10)}" stroke="${tree.colorB}" stroke-width="2" stroke-dasharray="2 5"/>`;
    s += `<circle cx="${f(b.cx)}" cy="${f(b.top - 6)}" r="30" fill="${th.palette.accent}" opacity="0.45" filter="url(#sg)"/><path d="${starPath(b.cx, b.top - 6, 26, 7, 4, 0)}" fill="#fff"/>`;
    return s;
  },
};

function trunk(b: ReturnType<typeof treeBox>, w: number, h: number, fill: string, ink: string, rel: number, radius: number) {
  const tw = w * rel;
  return `<rect x="${f(b.cx - tw / 2)}" y="${f(b.bottom - 16)}" width="${f(tw)}" height="${f(h - b.bottom + 6)}" rx="${radius}" fill="${fill}" stroke="${ink}" stroke-width="4"/>`;
}

export const TREE_STYLES = Object.keys(TREES);

export function treeSvg(tree: Tree, themeId: string, w = 600, h = 760) {
  const th = themeOf(themeId);
  const painter = TREES[tree.style] ?? TREES[th.treeStyle];
  return wrap(w, h, painter(tree, w, h, th));
}

/** Points (in tree-local px) along a zig-zag garland used for the animated light string. */
export function lightPath(tree: Tree, w: number, h: number, count: number): { x: number; y: number }[] {
  const { b, tiers } = tiersOf(tree, w, h);
  const segs: [number, number, number, number][] = [];
  tiers.forEach(({ y0, y1, hw }, i) => {
    const ya = y0 + (y1 - y0) * 0.45;
    const yb = y1 - (y1 - y0) * 0.1;
    const ha = b.halfAt(ya) * 0.85;
    const hb = hw * 0.85;
    if (i % 2 === 0) segs.push([b.cx - ha, ya, b.cx + hb, yb]);
    else segs.push([b.cx + ha, ya, b.cx - hb, yb]);
  });
  const lens = segs.map(([a, b2, c, d]) => Math.hypot(c - a, d - b2));
  const total = lens.reduce((x, y) => x + y, 0);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    let dist = ((i + 0.5) / count) * total;
    let k = 0;
    while (k < segs.length - 1 && dist > lens[k]) dist -= lens[k++];
    const [x0, y0, x1, y1] = segs[k];
    const t = dist / lens[k];
    out.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 14 });
  }
  return out;
}

// ---------------------------------------------------------------- scenes
const SCENES: Record<string, (bg: Bg, W: number, H: number, th: ReturnType<typeof themeOf>) => string> = {
  pinkRoom(bg, W, H, th) {
    const floorY = H * 0.78;
    let s = `<defs><pattern id="pp" width="60" height="60" patternUnits="userSpaceOnUse"><circle cx="15" cy="15" r="6" fill="#fff" opacity="0.6"/><path d="${heartPath(45, 45, 7)}" fill="${th.palette.treeA}" opacity="0.35"/></pattern></defs>`;
    s += `<rect width="${W}" height="${floorY}" fill="${bg.sky}"/><rect width="${W}" height="${floorY}" fill="url(#pp)"/>`;
    // window with heart panes
    const wx = W * 0.08,
      wy = H * 0.12,
      ww = W * 0.26,
      wh = H * 0.3;
    s += `<rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" rx="${ww / 2}" fill="#bfe3ff" stroke="#fff" stroke-width="14"/><path d="${heartPath(wx + ww / 2, wy + wh * 0.55, ww * 0.16)}" fill="#fff" opacity="0.8"/>`;
    // scalloped bunting
    let bunt = `M0 ${H * 0.06}`;
    for (let x = 0; x <= W; x += 80) bunt += ` Q${x + 40} ${H * 0.06 + 40} ${x + 80} ${H * 0.06}`;
    s += `<path d="${bunt}" stroke="#fff" stroke-width="6" fill="none"/>`;
    for (let x = 40; x < W; x += 80) s += `<path d="M${x - 18} ${H * 0.06 + 20} L${x + 18} ${H * 0.06 + 20} L${x} ${H * 0.06 + 56}Z" fill="${x % 160 ? th.palette.treeB : '#fff'}"/>`;
    s += `<rect y="${floorY}" width="${W}" height="${H - floorY}" fill="${bg.ground}"/>`;
    for (let x = 0; x < W; x += 90) s += `<line x1="${x}" y1="${floorY}" x2="${x - 40}" y2="${H}" stroke="#fff" stroke-width="3" opacity="0.5"/>`;
    s += `<rect y="${floorY - 6}" width="${W}" height="12" fill="#fff"/>`;
    return s;
  },
  washiPaper(bg, W, H, th) {
    const r = rng(31);
    let s = `<rect width="${W}" height="${H}" fill="${bg.sky}"/>`;
    for (let i = 0; i < 260; i++) s += `<path d="M${f(r() * W)} ${f(r() * H)} q${f(r() * 20 - 10)} ${f(r() * 8 - 4)} ${f(r() * 30 - 15)} ${f(r() * 6)}" stroke="#c9b99a" stroke-width="1" opacity="0.5" fill="none"/>`;
    s += `<circle cx="${W * 0.78}" cy="${H * 0.18}" r="${W * 0.09}" fill="${th.palette.accent}" opacity="0.85"/>`;
    // ink-wash mountains
    s += `<path d="M0 ${H * 0.62} Q${W * 0.15} ${H * 0.42} ${W * 0.3} ${H * 0.58} Q${W * 0.45} ${H * 0.36} ${W * 0.62} ${H * 0.56} Q${W * 0.8} ${H * 0.44} ${W} ${H * 0.6} V${H} H0Z" fill="#9aa79a" opacity="0.35"/>`;
    s += `<path d="M0 ${H * 0.7} Q${W * 0.25} ${H * 0.56} ${W * 0.5} ${H * 0.68} Q${W * 0.75} ${H * 0.58} ${W} ${H * 0.7} V${H} H0Z" fill="#6f7f6f" opacity="0.35"/>`;
    s += `<rect y="${H * 0.8}" width="${W}" height="${H * 0.2}" fill="${bg.ground}"/>`;
    // seigaiha wave band
    for (let x = 0; x < W + 40; x += 40) for (let k = 0; k < 3; k++) s += `<circle cx="${x}" cy="${H * 0.8 + 26}" r="${20 - k * 6}" fill="none" stroke="${th.palette.ink}" stroke-width="1.5" opacity="0.25"/>`;
    return s;
  },
  retroHalftone(bg, W, H, th) {
    let s = `<defs><pattern id="ht" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="3" fill="#000" opacity="0.18"/></pattern><radialGradient id="rsun" cx="0.5" cy="0.5"><stop offset="0" stop-color="#f2e6cc"/><stop offset="1" stop-color="#f2e6cc" stop-opacity="0"/></radialGradient></defs>`;
    s += `<rect width="${W}" height="${H}" fill="${bg.sky}"/><rect width="${W}" height="${H * 0.7}" fill="url(#ht)"/>`;
    s += `<circle cx="${W * 0.22}" cy="${H * 0.2}" r="${W * 0.11}" fill="#f2e6cc"/>`;
    // houses with lit windows
    const base = H * 0.72;
    [0.06, 0.24, 0.7, 0.86].forEach((p, i) => {
      const x = W * p,
        hw = W * 0.12,
        hh = H * (0.1 + (i % 2) * 0.04);
      s += `<rect x="${x}" y="${base - hh}" width="${hw}" height="${hh}" fill="${['#e24b3b', '#2f6f73', '#f2b134', '#3f8a6b'][i]}" stroke="${th.palette.ink}" stroke-width="4"/><path d="M${x - 8} ${base - hh} L${x + hw / 2} ${base - hh - hw * 0.5} L${x + hw + 8} ${base - hh}Z" fill="${th.palette.paper}" stroke="${th.palette.ink}" stroke-width="4"/><rect x="${x + hw * 0.32}" y="${base - hh * 0.65}" width="${hw * 0.36}" height="${hh * 0.32}" fill="#ffe39a" stroke="${th.palette.ink}" stroke-width="3"/>`;
    });
    s += `<path d="M0 ${base} Q${W / 2} ${base - 50} ${W} ${base} V${H} H0Z" fill="${bg.ground}" stroke="${th.palette.ink}" stroke-width="4"/>`;
    return s;
  },
  auroraNight(bg, W, H, th) {
    const r = rng(37);
    let s = `<defs><linearGradient id="an" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(bg.sky, -0.4)}"/><stop offset="1" stop-color="${bg.sky}"/></linearGradient><linearGradient id="au" x1="0" x2="1"><stop offset="0" stop-color="#7affd9" stop-opacity="0"/><stop offset="0.5" stop-color="#9f8cff" stop-opacity="0.65"/><stop offset="1" stop-color="#ff9ff3" stop-opacity="0"/></linearGradient><filter id="ab"><feGaussianBlur stdDeviation="18"/></filter></defs>`;
    s += `<rect width="${W}" height="${H}" fill="url(#an)"/>`;
    for (let i = 0; i < 3; i++) s += `<path d="M-50 ${H * (0.18 + i * 0.1)} C${W * 0.3} ${H * (0.05 + i * 0.12)} ${W * 0.6} ${H * (0.35 + i * 0.05)} ${W + 50} ${H * (0.15 + i * 0.08)}" stroke="url(#au)" stroke-width="${70 - i * 15}" fill="none" filter="url(#ab)"/>`;
    for (let i = 0; i < 120; i++) s += `<circle cx="${f(r() * W)}" cy="${f(r() * H * 0.7)}" r="${f(0.6 + r() * 1.8)}" fill="#fff" opacity="${f(0.3 + r() * 0.7)}"/>`;
    s += `<path d="M0 ${H * 0.8} Q${W * 0.3} ${H * 0.74} ${W * 0.6} ${H * 0.8} T${W} ${H * 0.78} V${H} H0Z" fill="${bg.ground}"/>`;
    return s;
  },
  gothicHall(bg, W, H, th) {
    let s = `<rect width="${W}" height="${H}" fill="${bg.sky}"/>`;
    // arches
    for (let i = 0; i < 4; i++) {
      const x = (W / 4) * i + W / 8;
      s += `<path d="M${x - W * 0.09} ${H * 0.8} V${H * 0.3} Q${x} ${H * 0.08} ${x + W * 0.09} ${H * 0.3} V${H * 0.8}" fill="${shade(bg.sky, 0.06)}" stroke="#3a2a34" stroke-width="6"/>`;
    }
    // rose window
    const cx = W / 2,
      cy = H * 0.2,
      R = W * 0.12;
    s += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#2a0a14" stroke="#5a4048" stroke-width="8"/>`;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      s += `<path d="M${cx} ${cy} L${f(cx + Math.cos(a) * R)} ${f(cy + Math.sin(a) * R)} A${R} ${R} 0 0 1 ${f(cx + Math.cos(a + Math.PI / 6) * R)} ${f(cy + Math.sin(a + Math.PI / 6) * R)}Z" fill="${['#7a0b1e', '#3a1060', '#b3122e', '#1a3a6a'][k % 4]}" stroke="#5a4048" stroke-width="3" opacity="0.9"/>`;
    }
    s += `<circle cx="${cx}" cy="${cy}" r="${R * 0.25}" fill="${th.lights[1] ?? '#d9a441'}"/>`;
    // candles
    [0.12, 0.88].forEach((p) => {
      const x = W * p;
      s += `<rect x="${x - 10}" y="${H * 0.62}" width="20" height="${H * 0.16}" fill="#e9dcc8"/><ellipse cx="${x}" cy="${H * 0.6}" rx="7" ry="14" fill="#ffb347"/><circle cx="${x}" cy="${H * 0.6}" r="40" fill="#ffb347" opacity="0.15"/>`;
    });
    s += `<rect y="${H * 0.8}" width="${W}" height="${H * 0.2}" fill="${bg.ground}"/>`;
    for (let x = 0; x < W; x += 80) s += `<path d="M${x} ${H * 0.8} L${x + 40} ${H} M${x + 80} ${H * 0.8} L${x + 40} ${H}" stroke="#2a1a24" stroke-width="2"/>`;
    return s;
  },
  pixelNight(bg, W, H, th) {
    const r = rng(41);
    const px = Math.round(W / 64);
    let s = `<rect width="${W}" height="${H}" fill="${bg.sky}"/>`;
    for (let i = 0; i < 90; i++) {
      const x = Math.floor((r() * W) / px) * px;
      const y = Math.floor((r() * H * 0.7) / px) * px;
      s += `<rect x="${x}" y="${y}" width="${px}" height="${px}" fill="#fff" opacity="${r() > 0.7 ? 1 : 0.5}"/>`;
    }
    // pixel moon
    const mx = Math.round((W * 0.8) / px) * px,
      my = Math.round((H * 0.12) / px) * px;
    for (let yy = -4; yy <= 4; yy++) for (let xx = -4; xx <= 4; xx++) if (xx * xx + yy * yy <= 18 && (xx + 2) ** 2 + (yy - 1) ** 2 > 12) s += `<rect x="${mx + xx * px}" y="${my + yy * px}" width="${px}" height="${px}" fill="#ffe680"/>`;
    // stepped snow hills
    const g = Math.round((H * 0.78) / px) * px;
    for (let x = 0; x < W; x += px) {
      const hh = Math.round(Math.sin(x / (W * 0.18)) * 2 + 3) * px;
      s += `<rect x="${x}" y="${g - hh}" width="${px}" height="${H - g + hh}" fill="${bg.ground}"/><rect x="${x}" y="${g - hh}" width="${px}" height="${px}" fill="#b8c8ff"/>`;
    }
    return s;
  },
  forestGlade(bg, W, H, th) {
    const r = rng(43);
    let s = `<defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg.sky}"/><stop offset="1" stop-color="${shade(bg.sky, 0.4)}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#fg)"/>`;
    // three layers of distant firs (atmospheric perspective)
    [0.55, 0.65, 0.74].forEach((yb, layer) => {
      const col = shade(th.palette.treeB, 0.55 - layer * 0.22);
      for (let x = -40; x < W + 40; x += 50 + r() * 50) {
        const hh = H * (0.12 + r() * 0.1) * (1 + layer * 0.2);
        const hw = hh * 0.32;
        s += `<path d="M${f(x)} ${f(H * yb - hh)} L${f(x + hw)} ${f(H * yb)} L${f(x - hw)} ${f(H * yb)}Z" fill="${col}"/>`;
      }
    });
    s += `<rect y="${H * 0.74}" width="${W}" height="${H * 0.26}" fill="${bg.ground}"/>`;
    // fireflies / warm motes
    for (let i = 0; i < 30; i++) s += `<circle cx="${f(r() * W)}" cy="${f(H * 0.3 + r() * H * 0.45)}" r="${f(1.5 + r() * 2)}" fill="#ffe7a0" opacity="0.7"/>`;
    return s;
  },
  cozyRoom(bg, W, H, th) {
    const floorY = H * 0.76;
    let s = `<defs><pattern id="cz" width="70" height="70" patternUnits="userSpaceOnUse"><rect width="70" height="70" fill="${bg.sky}"/><path d="M0 35 H70 M35 0 V70" stroke="${shade(bg.sky, -0.08)}" stroke-width="10"/></pattern></defs>`;
    s += `<rect width="${W}" height="${floorY}" fill="url(#cz)"/>`;
    // window with snow, cat silhouette on sill
    const wx = W * 0.62,
      wy = H * 0.14,
      ww = W * 0.3,
      wh = H * 0.3;
    s += `<rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" fill="#2b3f66" stroke="#fff8ee" stroke-width="14"/><line x1="${wx + ww / 2}" y1="${wy}" x2="${wx + ww / 2}" y2="${wy + wh}" stroke="#fff8ee" stroke-width="8"/><line x1="${wx}" y1="${wy + wh / 2}" x2="${wx + ww}" y2="${wy + wh / 2}" stroke="#fff8ee" stroke-width="8"/>`;
    s += `<g transform="translate(${wx + ww * 0.7} ${wy + wh + 2})" fill="${th.palette.ink}"><ellipse cx="0" cy="-22" rx="26" ry="22"/><circle cx="-14" cy="-50" r="16"/><path d="M-26 -58 L-24 -76 L-14 -64Z M-4 -60 L-2 -78 L-12 -66Z"/><path d="M24 -10 Q50 -20 40 -50" stroke="${th.palette.ink}" stroke-width="8" fill="none"/></g>`;
    s += `<rect y="${floorY}" width="${W}" height="${H - floorY}" fill="${bg.ground}"/>`;
    s += `<ellipse cx="${W / 2}" cy="${H * 0.9}" rx="${W * 0.42}" ry="${H * 0.07}" fill="${th.palette.accent}" opacity="0.55"/><ellipse cx="${W / 2}" cy="${H * 0.9}" rx="${W * 0.36}" ry="${H * 0.05}" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="10 10" opacity="0.6"/>`;
    return s;
  },
  snowHills(bg, W, H, th) {
    const r = rng(47);
    let s = `<defs><linearGradient id="sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(bg.sky, -0.15)}"/><stop offset="1" stop-color="${shade(bg.sky, 0.5)}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sh)"/>`;
    s += `<path d="M0 ${H * 0.58} Q${W * 0.25} ${H * 0.48} ${W * 0.55} ${H * 0.6} T${W} ${H * 0.55} V${H} H0Z" fill="#e3eef8"/>`;
    // small village
    for (let i = 0; i < 5; i++) {
      const x = W * (0.06 + i * 0.2) + r() * 30,
        y = H * 0.6 + r() * 20,
        s2 = 30 + r() * 20;
      s += `<rect x="${f(x)}" y="${f(y - s2)}" width="${f(s2)}" height="${f(s2)}" fill="${['#c8102e', '#2b5daa', '#e8b83a'][i % 3]}"/><path d="M${f(x - 6)} ${f(y - s2)} L${f(x + s2 / 2)} ${f(y - s2 * 1.6)} L${f(x + s2 + 6)} ${f(y - s2)}Z" fill="#fff"/><rect x="${f(x + s2 * 0.35)}" y="${f(y - s2 * 0.6)}" width="${f(s2 * 0.3)}" height="${f(s2 * 0.3)}" fill="#ffe39a"/>`;
    }
    s += `<path d="M0 ${H * 0.74} Q${W * 0.4} ${H * 0.66} ${W} ${H * 0.76} V${H} H0Z" fill="${bg.ground}"/>`;
    return s;
  },
  plainPaper(bg, W, H) {
    let s = `<rect width="${W}" height="${H}" fill="${bg.sky}"/>`;
    for (let y = 40; y < H; y += 40) s += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#000" stroke-opacity="0.04"/>`;
    s += `<line x1="${W * 0.12}" y1="${H * 0.86}" x2="${W * 0.88}" y2="${H * 0.86}" stroke="#1e1e1e" stroke-width="2"/>`;
    return s;
  },
  candyLand(bg, W, H, th) {
    let s = `<rect width="${W}" height="${H}" fill="${bg.sky}"/>`;
    // cotton clouds
    [[0.2, 0.14], [0.72, 0.1], [0.5, 0.26]].forEach(([x, y]) => {
      s += `<g fill="#fff">${[0, 1, 2, 3].map((k) => `<circle cx="${W * x + (k - 1.5) * 36}" cy="${H * y + (k % 2) * -14}" r="${34 + (k % 2) * 8}"/>`).join('')}</g>`;
    });
    // gumdrop hills
    ['#ff8fb8', '#7ed6a7', '#ffe066', '#8fc7ff'].forEach((c, i) => {
      const x = (W / 3.2) * i;
      s += `<path d="M${x - 60} ${H * 0.8} Q${x + W * 0.16} ${H * (0.5 + (i % 2) * 0.08)} ${x + W * 0.38} ${H * 0.8}Z" fill="${c}" stroke="${th.palette.ink}" stroke-width="3"/>`;
    });
    s += `<rect y="${H * 0.79}" width="${W}" height="${H * 0.21}" fill="${bg.ground}"/>`;
    // candy cane fence
    for (let x = 30; x < W; x += 70) s += `<path d="M${x} ${H} V${H * 0.84} a14 14 0 0 1 28 0" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M${x} ${H} V${H * 0.84} a14 14 0 0 1 28 0" stroke="${th.palette.accent}" stroke-width="10" fill="none" stroke-dasharray="8 8" stroke-linecap="butt"/>`;
    return s;
  },
  starNight(bg, W, H, th) {
    const r = rng(53);
    let s = `<defs><radialGradient id="sn" cx="0.5" cy="0.2" r="0.9"><stop offset="0" stop-color="${shade(bg.sky, 0.18)}"/><stop offset="1" stop-color="${shade(bg.sky, -0.3)}"/></radialGradient><filter id="sb"><feGaussianBlur stdDeviation="3"/></filter></defs><rect width="${W}" height="${H}" fill="url(#sn)"/>`;
    for (let i = 0; i < 260; i++) {
      const rr = r() < 0.08 ? 2.4 : 0.5 + r() * 1.2;
      s += `<circle cx="${f(r() * W)}" cy="${f(r() * H * 0.85)}" r="${f(rr)}" fill="#fff" opacity="${f(0.35 + r() * 0.65)}"/>`;
    }
    // milky way band
    s += `<path d="M-40 ${H * 0.45} Q${W * 0.5} ${H * 0.05} ${W + 40} ${H * 0.2}" stroke="#cfe0ff" stroke-width="90" opacity="0.08" fill="none" filter="url(#sb)"/>`;
    // crescent moon + a small constellation
    s += `<circle cx="${W * 0.82}" cy="${H * 0.14}" r="${W * 0.06}" fill="#ffe9a0"/><circle cx="${W * 0.845}" cy="${H * 0.125}" r="${W * 0.055}" fill="${shade(bg.sky, -0.1)}"/>`;
    const cs = [[0.1, 0.2], [0.17, 0.15], [0.25, 0.19], [0.3, 0.28], [0.22, 0.31]];
    s += `<path d="M${cs.map(([x, y]) => `${W * x} ${H * y}`).join(' L')}" stroke="${th.palette.accent}" stroke-width="1.5" opacity="0.6" fill="none"/>`;
    cs.forEach(([x, y]) => (s += `<circle cx="${W * x}" cy="${H * y}" r="3" fill="#fff"/>`));
    s += `<path d="M0 ${H * 0.84} Q${W * 0.5} ${H * 0.78} ${W} ${H * 0.84} V${H} H0Z" fill="${bg.ground}"/>`;
    return s;
  },
};
export const SCENE_STYLES = Object.keys(SCENES);

export function sceneSvg(bg: Bg, themeId: string, W: number, H: number) {
  const th = themeOf(themeId);
  const painter = SCENES[bg.scene] ?? SCENES[th.scene];
  let body = painter(bg, W, H, th);
  if (bg.snowGround) {
    const r = rng(59);
    let d = `M0 ${H * 0.9}`;
    for (let x = 0; x <= W; x += W / 10) d += ` Q${f(x + W / 20)} ${f(H * (0.87 + r() * 0.03))} ${f(x + W / 10)} ${f(H * 0.9)}`;
    body += `<path d="${d} V${H} H0Z" fill="${th.snowColor}" opacity="0.95"/>`;
  }
  return wrap(W, H, body);
}
