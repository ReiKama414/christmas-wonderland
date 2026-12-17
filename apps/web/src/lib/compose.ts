// Ornament face & 2D ornament compositing (Canvas 2D). Shared by the workshop, 2D studio, tray thumbnails and 3D textures.
import { fontName } from './fonts';
import { assetSvg, heartPath, shade, starPath, type ImageFilters, type MaskShape, type OrnamentDesign } from '@cw/shared';

const imgCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(src: string): Promise<HTMLImageElement> {
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => {
        imgCache.delete(src);
        reject(new Error('image load failed'));
      };
      img.src = src;
    });
    imgCache.set(src, p);
  }
  return p;
}

export const svgDataUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function filterString(f: ImageFilters) {
  return `brightness(${f.brightness}) contrast(${f.contrast}) saturate(${f.saturate}) hue-rotate(${f.hue}deg) grayscale(${f.grayscale}) sepia(${f.sepia})${f.blur ? ` blur(${f.blur}px)` : ''}`;
}

export function maskPath(ctx: CanvasRenderingContext2D, shape: MaskShape, x: number, y: number, w: number, h: number) {
  const cx = x + w / 2,
    cy = y + h / 2;
  ctx.beginPath();
  switch (shape) {
    case 'circle':
      ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case 'rounded': {
      const r = Math.min(w, h) * 0.18;
      ctx.roundRect(x, y, w, h, r);
      break;
    }
    case 'heart': {
      const p = new Path2D(heartPath(cx, cy + h * 0.02, Math.min(w, h) * 0.5));
      ctx.closePath();
      return p;
    }
    case 'star': {
      const p = new Path2D(starPath(cx, cy + h * 0.04, Math.min(w, h) * 0.52, Math.min(w, h) * 0.26));
      return p;
    }
    case 'arch':
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + w / 2);
      ctx.arc(cx, y + w / 2, w / 2, Math.PI, 0);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      break;
    case 'hexagon':
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3;
        ctx.lineTo(cx + Math.cos(a) * w / 2, cy + Math.sin(a) * h / 2);
      }
      ctx.closePath();
      break;
    case 'scallop': {
      const n = 14;
      for (let i = 0; i <= n * 4; i++) {
        const a = (i / (n * 4)) * Math.PI * 2;
        const r = 0.92 + 0.08 * Math.abs(Math.sin(a * n * 0.5));
        ctx.lineTo(cx + Math.cos(a) * (w / 2) * r, cy + Math.sin(a) * (h / 2) * r);
      }
      ctx.closePath();
      break;
    }
    default:
      ctx.rect(x, y, w, h);
  }
  return null;
}

function clipShape(ctx: CanvasRenderingContext2D, shape: MaskShape, x: number, y: number, w: number, h: number) {
  const p = maskPath(ctx, shape, x, y, w, h);
  if (p) ctx.clip(p);
  else ctx.clip();
}

/** Outline an alpha silhouette by stamping a tinted copy around it. */
export function strokeSilhouette(src: HTMLCanvasElement, width: number, color: string): HTMLCanvasElement {
  if (width <= 0) return src;
  const pad = Math.ceil(width) + 2;
  const out = makeCanvas(src.width + pad * 2, src.height + pad * 2);
  const ctx = out.getContext('2d')!;
  const tint = makeCanvas(src.width, src.height);
  const tctx = tint.getContext('2d')!;
  tctx.drawImage(src, 0, 0);
  tctx.globalCompositeOperation = 'source-in';
  tctx.fillStyle = color;
  tctx.fillRect(0, 0, tint.width, tint.height);
  const steps = Math.max(16, Math.round(width * 3));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    ctx.drawImage(tint, pad + Math.cos(a) * width, pad + Math.sin(a) * width);
  }
  ctx.drawImage(tint, pad, pad); // fill interior gaps
  ctx.drawImage(src, pad, pad);
  return out;
}

async function sourceFor(design: OrnamentDesign): Promise<CanvasImageSource | null> {
  if (design.image) return loadImage(design.image);
  if (design.assetId) {
    const s = assetSvg(design.assetId);
    if (s) return loadImage(svgDataUrl(s));
  }
  return null;
}

/**
 * The "face" of an ornament: user photo / asset / text with mask, filters, stroke, glow and shadow,
 * fitted in a square canvas with transparent background.
 */
export async function renderFace(design: OrnamentDesign, size = 512): Promise<HTMLCanvasElement> {
  const inner = makeCanvas(size, size);
  const ctx = inner.getContext('2d')!;
  const src = await sourceFor(design).catch(() => null);
  const pad = size * 0.06 + design.strokeWidth * (size / 256);
  const box = size - pad * 2;
  if (src) {
    const sw = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width;
    const sh = (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height;
    const fill = design.mask !== 'none';
    const k = fill ? Math.max(box / sw, box / sh) : Math.min(box / sw, box / sh);
    const dw = sw * k,
      dh = sh * k;
    ctx.save();
    if (fill) clipShape(ctx, design.mask, pad, pad, box, box);
    ctx.filter = filterString(design.filters);
    ctx.globalAlpha = design.opacity;
    ctx.drawImage(src, pad + (box - dw) / 2, pad + (box - dh) / 2, dw, dh);
    ctx.restore();
  }
  if (design.type === 'text' || (!src && design.text)) {
    drawFitText(ctx, design.text || 'Joy', fontName(design.font), design.baseColor, pad, box, design.accentColor);
  }
  let out = inner;
  if (design.strokeWidth > 0) {
    out = strokeSilhouette(inner, design.strokeWidth * (size / 256), design.strokeColor);
    // crop back to size
    const c = makeCanvas(size, size);
    c.getContext('2d')!.drawImage(out, (size - out.width) / 2, (size - out.height) / 2);
    out = c;
  }
  if (design.glow > 0 || design.shadow > 0) {
    const c = makeCanvas(size, size);
    const g = c.getContext('2d')!;
    if (design.glow > 0) {
      g.save();
      g.shadowColor = design.glowColor;
      g.shadowBlur = size * 0.08 * design.glow;
      for (let i = 0; i < 2; i++) g.drawImage(out, 0, 0);
      g.restore();
    }
    if (design.shadow > 0) {
      g.save();
      g.shadowColor = `rgba(0,0,0,${0.45 * design.shadow})`;
      g.shadowBlur = size * 0.03;
      g.shadowOffsetY = size * 0.015;
      g.drawImage(out, 0, 0);
      g.restore();
    } else g.drawImage(out, 0, 0);
    out = c;
  }
  return out;
}

export function drawFitText(ctx: CanvasRenderingContext2D, text: string, font: string, color: string, pad: number, box: number, outline?: string) {
  const lines = text.split('\n').slice(0, 4);
  let fs = box / Math.max(2, lines.length * 1.25);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (;;) {
    ctx.font = `700 ${fs}px "${font}", "Huninn", sans-serif`;
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (widest <= box || fs < 10) break;
    fs *= 0.92;
  }
  const lh = fs * 1.15;
  const y0 = pad + box / 2 - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => {
    if (outline) {
      ctx.lineWidth = fs * 0.12;
      ctx.strokeStyle = outline;
      ctx.lineJoin = 'round';
      ctx.strokeText(l, pad + box / 2, y0 + i * lh);
    }
    ctx.fillStyle = color;
    ctx.fillText(l, pad + box / 2, y0 + i * lh);
  });
  ctx.restore();
}

// ------------------------------------------------------------------ 2D ornament look per type
function drawHook(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.strokeStyle = '#b8955a';
  ctx.lineWidth = s * 0.012;
  ctx.beginPath();
  ctx.arc(x, y - s * 0.03, s * 0.025, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function gloss(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const g = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.05, cx - r * 0.3, cy - r * 0.35, r * 0.6);
  g.addColorStop(0, 'rgba(255,255,255,0.75)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

function medallion(ctx: CanvasRenderingContext2D, face: HTMLCanvasElement, cx: number, cy: number, r: number, ring: string) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#fff8ea';
  ctx.fill();
  ctx.clip();
  ctx.drawImage(face, cx - r * 1.12, cy - r * 1.12, r * 2.24, r * 2.24);
  ctx.restore();
  ctx.lineWidth = r * 0.16;
  ctx.strokeStyle = ring;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}

/** Full 2D look of an ornament (bauble body, star, stocking…) around its face. Returns a square canvas. */
/**
 * Where an off-centre hook puts the ornament: hung at (x, y) of its box, it tilts until the centre is below the
 * hook. Null for the default top-centre hook. `tilt` is in radians, counter-clockwise with y up.
 */
export function hangTransform(hp: OrnamentDesign['hangPoint'] | undefined): { x: number; y: number; tilt: number } | null {
  if (!hp || (Math.abs(hp.x - 0.5) < 0.01 && hp.y < 0.01)) return null;
  const x = Math.min(0.95, Math.max(0.05, hp.x));
  const y = Math.min(0.4, Math.max(0, hp.y)); // at or below the middle it would hang upside down
  return { x, y, tilt: Math.atan2(x - 0.5, 0.5 - y) };
}

/** A point picked on the (possibly tilted) 2D preview, 0..1, back to the ornament's own box. */
export function hangPointAt(current: OrnamentDesign['hangPoint'], px: number, py: number) {
  const hang = hangTransform(current);
  let x = px;
  let y = py;
  if (hang) {
    const cos = Math.cos(hang.tilt);
    const sin = Math.sin(hang.tilt);
    const fit = 1 / (Math.abs(cos) + Math.abs(sin));
    const dx = (px - 0.5) / fit;
    const dy = (py - 0.5) / fit + Math.hypot(hang.x - 0.5, 0.5 - hang.y);
    x = hang.x + dx * cos - dy * sin;
    y = hang.y + dx * sin + dy * cos;
  }
  return { x: Math.min(0.95, Math.max(0.05, x)), y: Math.min(0.4, Math.max(0, y)) };
}

export async function renderOrnament2D(design: OrnamentDesign, size = 256): Promise<HTMLCanvasElement> {
  const hang = hangTransform(design.hangPoint);
  const art = await renderUpright2D(design, size, !hang);
  if (!hang) return art;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  // shrink so the tilted square still fits, then pin the hook to the top centre
  const fit = 1 / (Math.abs(Math.cos(hang.tilt)) + Math.abs(Math.sin(hang.tilt)));
  const drop = Math.hypot(hang.x - 0.5, 0.5 - hang.y); // hook → centre
  ctx.translate(size / 2, size / 2 - drop * fit * size);
  // cord from the hook to the body, behind the art: the corner of a cut-out is often empty
  ctx.strokeStyle = '#b8955a';
  ctx.lineWidth = size * 0.012;
  ctx.beginPath();
  ctx.arc(0, size * 0.026, size * 0.02, 0, Math.PI * 2);
  ctx.moveTo(0, size * 0.046);
  ctx.lineTo(0, drop * fit * size);
  ctx.stroke();
  ctx.rotate(-hang.tilt);
  ctx.scale(fit, fit);
  ctx.drawImage(art, -hang.x * size, -hang.y * size);
  return c;
}

async function renderUpright2D(design: OrnamentDesign, size: number, showHook: boolean): Promise<HTMLCanvasElement> {
  const hook = showHook ? drawHook : () => {};
  const face = await renderFace(design, size * 2);
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const s = size;
  const base = design.baseColor;
  const acc = design.accentColor;
  const cx = s / 2;
  switch (design.type) {
    case 'glassBall':
    case 'bell': {
      if (design.type === 'bell') {
        const g = ctx.createLinearGradient(s * 0.2, 0, s * 0.8, 0);
        g.addColorStop(0, shade(base, 0.4));
        g.addColorStop(0.5, base);
        g.addColorStop(1, shade(base, -0.45));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx, s * 0.14);
        ctx.bezierCurveTo(s * 0.26, s * 0.14, s * 0.24, s * 0.5, s * 0.22, s * 0.62);
        ctx.quadraticCurveTo(s * 0.18, s * 0.76, s * 0.1, s * 0.82);
        ctx.lineTo(s * 0.9, s * 0.82);
        ctx.quadraticCurveTo(s * 0.82, s * 0.76, s * 0.78, s * 0.62);
        ctx.bezierCurveTo(s * 0.76, s * 0.5, s * 0.74, s * 0.14, cx, s * 0.14);
        ctx.fill();
        ctx.fillStyle = shade(base, -0.3);
        ctx.beginPath();
        ctx.arc(cx, s * 0.88, s * 0.05, 0, Math.PI * 2);
        ctx.fill();
        medallion(ctx, face, cx, s * 0.5, s * 0.19, acc);
        hook(ctx, cx, s * 0.14, s);
        break;
      }
      const r = s * 0.4;
      const cy = s * 0.56;
      const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
      g.addColorStop(0, shade(base, 0.45));
      g.addColorStop(0.55, base);
      g.addColorStop(1, shade(base, -0.5));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      medallion(ctx, face, cx, cy, r * 0.62, acc);
      gloss(ctx, cx, cy, r);
      ctx.fillStyle = acc;
      ctx.fillRect(cx - s * 0.07, cy - r - s * 0.07, s * 0.14, s * 0.09);
      hook(ctx, cx, cy - r - s * 0.07, s);
      break;
    }
    case 'star': {
      const p = new Path2D(starPath(cx, s * 0.54, s * 0.46, s * 0.21));
      const g = ctx.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, shade(base, 0.35));
      g.addColorStop(1, shade(base, -0.35));
      ctx.fillStyle = g;
      ctx.fill(p);
      ctx.lineWidth = s * 0.02;
      ctx.strokeStyle = shade(base, -0.5);
      ctx.stroke(p);
      medallion(ctx, face, cx, s * 0.56, s * 0.17, acc);
      hook(ctx, cx, s * 0.08, s);
      break;
    }
    case 'stocking': {
      ctx.save();
      ctx.translate(s * 0.14, s * 0.06);
      ctx.scale(s / 112, s / 112);
      const body = new Path2D('M14 20 L58 20 L58 62 C70 64 80 70 80 84 C80 98 62 100 50 94 L22 80 C10 74 14 62 14 60 Z');
      ctx.fillStyle = base;
      ctx.fill(body);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = shade(base, -0.45);
      ctx.stroke(body);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(8, 6, 56, 18, 7);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      medallion(ctx, face, s * 0.4, s * 0.48, s * 0.15, acc);
      hook(ctx, s * 0.2, s * 0.08, s);
      break;
    }
    case 'frame':
    case 'woodSign':
    case 'metalTag':
    case 'acrylic': {
      const pad = s * 0.12;
      const rr = design.type === 'metalTag' ? s * 0.12 : design.type === 'acrylic' ? s * 0.06 : s * 0.03;
      ctx.fillStyle = design.type === 'woodSign' ? '#a8713f' : design.type === 'metalTag' ? '#c9ced6' : design.type === 'acrylic' ? 'rgba(220,240,255,0.55)' : acc;
      ctx.beginPath();
      ctx.roundRect(pad * 0.5, pad, s - pad, s - pad * 1.3, rr);
      ctx.fill();
      ctx.lineWidth = s * 0.018;
      ctx.strokeStyle = design.type === 'acrylic' ? 'rgba(255,255,255,0.9)' : shade(design.type === 'woodSign' ? '#a8713f' : acc, -0.45);
      ctx.stroke();
      if (design.type === 'woodSign') {
        ctx.strokeStyle = 'rgba(80,40,10,0.25)';
        for (let y = pad + 10; y < s - pad; y += 14) {
          ctx.beginPath();
          ctx.moveTo(pad, y);
          ctx.bezierCurveTo(s * 0.4, y + 4, s * 0.6, y - 4, s - pad, y);
          ctx.stroke();
        }
      }
      const inset = pad * 1.25;
      ctx.drawImage(face, inset * 0.6, inset * 1.05, s - inset * 1.2, s - inset * 1.6);
      hook(ctx, cx, pad, s);
      break;
    }
    case 'heart': {
      const p = new Path2D(heartPath(cx, s * 0.54, s * 0.42));
      ctx.fillStyle = base;
      ctx.fill(p);
      ctx.save();
      ctx.clip(p);
      ctx.drawImage(face, s * 0.18, s * 0.2, s * 0.64, s * 0.64);
      ctx.restore();
      ctx.lineWidth = s * 0.03;
      ctx.strokeStyle = acc;
      ctx.stroke(p);
      hook(ctx, cx, s * 0.2, s);
      break;
    }
    case 'envelope': {
      ctx.fillStyle = '#fbf4e4';
      ctx.strokeStyle = '#b79f73';
      ctx.lineWidth = s * 0.012;
      ctx.beginPath();
      ctx.roundRect(s * 0.08, s * 0.24, s * 0.84, s * 0.56, s * 0.03);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.08, s * 0.26);
      ctx.lineTo(cx, s * 0.56);
      ctx.lineTo(s * 0.92, s * 0.26);
      ctx.stroke();
      ctx.drawImage(face, s * 0.6, s * 0.3, s * 0.26, s * 0.26);
      ctx.fillStyle = base;
      ctx.beginPath();
      ctx.arc(cx, s * 0.56, s * 0.07, 0, Math.PI * 2);
      ctx.fill();
      hook(ctx, cx, s * 0.24, s);
      break;
    }
    case 'giftBox': {
      ctx.fillStyle = base;
      ctx.fillRect(s * 0.16, s * 0.36, s * 0.68, s * 0.52);
      ctx.fillStyle = shade(base, 0.12);
      ctx.fillRect(s * 0.12, s * 0.28, s * 0.76, s * 0.12);
      ctx.drawImage(face, s * 0.24, s * 0.44, s * 0.52, s * 0.4);
      ctx.fillStyle = acc;
      ctx.fillRect(cx - s * 0.04, s * 0.28, s * 0.08, s * 0.6);
      ctx.beginPath();
      ctx.ellipse(cx - s * 0.1, s * 0.24, s * 0.1, s * 0.06, -0.4, 0, Math.PI * 2);
      ctx.ellipse(cx + s * 0.1, s * 0.24, s * 0.1, s * 0.06, 0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'snowflake': {
      ctx.save();
      ctx.translate(cx, s * 0.52);
      ctx.strokeStyle = '#e8f2ff';
      ctx.lineCap = 'round';
      ctx.lineWidth = s * 0.05;
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -s * 0.42);
        ctx.moveTo(0, -s * 0.24);
        ctx.lineTo(s * 0.1, -s * 0.33);
        ctx.moveTo(0, -s * 0.24);
        ctx.lineTo(-s * 0.1, -s * 0.33);
        ctx.stroke();
      }
      ctx.restore();
      medallion(ctx, face, cx, s * 0.52, s * 0.17, '#9cc3ee');
      break;
    }
    case 'bow': {
      ctx.fillStyle = base;
      ctx.beginPath();
      ctx.ellipse(s * 0.3, s * 0.4, s * 0.22, s * 0.14, -0.35, 0, Math.PI * 2);
      ctx.ellipse(s * 0.7, s * 0.4, s * 0.22, s * 0.14, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(s * 0.38, s * 0.45, s * 0.08, s * 0.4);
      ctx.fillRect(s * 0.54, s * 0.45, s * 0.08, s * 0.4);
      medallion(ctx, face, cx, s * 0.43, s * 0.13, acc);
      break;
    }
    case 'candy': {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = s * 0.12;
      ctx.strokeStyle = '#fff';
      const path = new Path2D(`M${s * 0.62} ${s * 0.92} L${s * 0.62} ${s * 0.36} C${s * 0.62} ${s * 0.1} ${s * 0.3} ${s * 0.1} ${s * 0.3} ${s * 0.32}`);
      ctx.stroke(path);
      ctx.lineCap = 'butt'; // round caps would close the gaps between stripes
      ctx.setLineDash([s * 0.05, s * 0.06]);
      ctx.strokeStyle = base;
      ctx.stroke(path);
      ctx.restore();
      medallion(ctx, face, s * 0.62, s * 0.62, s * 0.12, acc);
      break;
    }
    case 'plush': {
      ctx.fillStyle = base;
      ctx.beginPath();
      ctx.arc(s * 0.28, s * 0.26, s * 0.1, 0, Math.PI * 2);
      ctx.arc(s * 0.72, s * 0.26, s * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, s * 0.56, s * 0.38, s * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      medallion(ctx, face, cx, s * 0.54, s * 0.24, shade(base, -0.3));
      break;
    }
    case 'petPhoto': {
      medallion(ctx, face, cx, s * 0.54, s * 0.36, acc);
      ctx.fillStyle = acc;
      for (const [x, y] of [
        [0.2, 0.2],
        [0.8, 0.2],
        [0.12, 0.42],
        [0.88, 0.42],
      ])
        ctx.beginPath(), ctx.arc(s * x, s * y, s * 0.05, 0, Math.PI * 2), ctx.fill();
      hook(ctx, cx, s * 0.18, s);
      break;
    }
    default: {
      // photoTag / memeStandee / text: the face itself, cut out
      ctx.drawImage(face, 0, 0, s, s);
      if (design.type === 'photoTag') hook(ctx, cx, s * 0.06, s);
    }
  }
  return c;
}

const thumbCache = new Map<string, string>();
export async function ornamentThumb(design: OrnamentDesign, size = 160): Promise<string> {
  // every visible option belongs in the key, or an edited design keeps its old thumbnail
  const key = JSON.stringify([{ ...design, image: design.image && [design.image.length, design.image.slice(-40)] }, size]);
  const hit = thumbCache.get(key);
  if (hit) return hit;
  const c = await renderOrnament2D(design, size);
  const url = c.toDataURL('image/png');
  thumbCache.set(key, url);
  return url;
}
