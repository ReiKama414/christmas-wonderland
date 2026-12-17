// Browser-side image processing for the Ornament Workshop. No network, no paid APIs.
import { loadImage, makeCanvas } from './compose';

export const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.png,.jpg,.jpeg,.webp,.gif,.svg';

/** Read a user file into a canvas (max edge clamp keeps memory sane on phones). GIF uses its first frame. */
export async function fileToCanvas(file: File, maxEdge = 1600): Promise<HTMLCanvasElement> {
  if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type) && !/\.(png|jpe?g|webp|gif|svg)$/i.test(file.name)) throw new Error('Unsupported file type');
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    let w = img.naturalWidth || 1024,
      h = img.naturalHeight || 1024;
    const k = Math.min(1, maxEdge / Math.max(w, h));
    w = Math.round(w * k);
    h = Math.round(h * k);
    const c = makeCanvas(w, h);
    c.getContext('2d')!.drawImage(img, 0, 0, w, h);
    return c;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function cropCanvas(src: HTMLCanvasElement, r: { x: number; y: number; w: number; h: number }) {
  const x = Math.max(0, Math.round(r.x)),
    y = Math.max(0, Math.round(r.y));
  const w = Math.max(1, Math.min(src.width - x, Math.round(r.w))),
    h = Math.max(1, Math.min(src.height - y, Math.round(r.h)));
  const c = makeCanvas(w, h);
  c.getContext('2d')!.drawImage(src, x, y, w, h, 0, 0, w, h);
  return c;
}

function colorDist(d: Uint8ClampedArray, i: number, r: number, g: number, b: number) {
  const dr = d[i] - r,
    dg = d[i + 1] - g,
    db = d[i + 2] - b;
  // perceptual-ish weights
  return Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db);
}

/**
 * Automatic background removal: estimates the background colour(s) from the border, then flood-fills
 * from every border pixel through pixels close to those colours. Works well for photos on plain or
 * softly-graded backgrounds (the typical "meme cut-out"). Returns an alpha mask (0..255).
 */
export function autoMask(src: HTMLCanvasElement, tolerance = 38): Uint8ClampedArray {
  const { width: w, height: h } = src;
  const data = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const mask = new Uint8ClampedArray(w * h).fill(255);
  // already transparent pixels are background
  for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] < 20) mask[i] = 0;
  // sample border colours into up to 6 clusters
  const samples: [number, number, number][] = [];
  const push = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    if (data[i + 3] > 20) samples.push([data[i], data[i + 1], data[i + 2]]);
  };
  for (let x = 0; x < w; x += Math.max(1, Math.floor(w / 80))) push(x, 0), push(x, h - 1);
  for (let y = 0; y < h; y += Math.max(1, Math.floor(h / 80))) push(0, y), push(w - 1, y);
  const clusters: { c: [number, number, number]; n: number }[] = [];
  for (const s of samples) {
    const hit = clusters.find((k) => Math.hypot(k.c[0] - s[0], k.c[1] - s[1], k.c[2] - s[2]) < 40);
    if (hit) {
      hit.c = [(hit.c[0] * hit.n + s[0]) / (hit.n + 1), (hit.c[1] * hit.n + s[1]) / (hit.n + 1), (hit.c[2] * hit.n + s[2]) / (hit.n + 1)];
      hit.n++;
    } else if (clusters.length < 6) clusters.push({ c: s, n: 1 });
  }
  const bg = clusters.filter((k) => k.n >= Math.max(3, samples.length * 0.04)).map((k) => k.c);
  if (!bg.length) return mask;
  const visited = new Uint8Array(w * h);
  const stack: number[] = [];
  const seed = (x: number, y: number) => {
    const p = y * w + x;
    if (!visited[p]) {
      visited[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < w; x++) seed(x, 0), seed(x, h - 1);
  for (let y = 0; y < h; y++) seed(0, y), seed(w - 1, y);
  while (stack.length) {
    const p = stack.pop()!;
    const i = p * 4;
    let near = data[i + 3] < 20;
    if (!near) for (const c of bg) if (colorDist(data, i, c[0], c[1], c[2]) < tolerance) { near = true; break; }
    if (!near) continue;
    mask[p] = 0;
    const x = p % w,
      y = (p / w) | 0;
    if (x > 0 && !visited[p - 1]) (visited[p - 1] = 1), stack.push(p - 1);
    if (x < w - 1 && !visited[p + 1]) (visited[p + 1] = 1), stack.push(p + 1);
    if (y > 0 && !visited[p - w]) (visited[p - w] = 1), stack.push(p - w);
    if (y < h - 1 && !visited[p + w]) (visited[p + w] = 1), stack.push(p + w);
  }
  return keepLargestIsland(mask, w, h);
}

/** Remove small specks: keep connected foreground components larger than 2% of the largest. */
function keepLargestIsland(mask: Uint8ClampedArray, w: number, h: number) {
  const label = new Int32Array(w * h).fill(-1);
  const sizes: number[] = [];
  for (let p = 0; p < w * h; p++) {
    if (mask[p] === 0 || label[p] >= 0) continue;
    const id = sizes.length;
    let n = 0;
    const st = [p];
    label[p] = id;
    while (st.length) {
      const q = st.pop()!;
      n++;
      const x = q % w,
        y = (q / w) | 0;
      for (const r of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, y > 0 ? q - w : -1, y < h - 1 ? q + w : -1])
        if (r >= 0 && mask[r] && label[r] < 0) {
          label[r] = id;
          st.push(r);
        }
    }
    sizes.push(n);
  }
  if (!sizes.length) return mask;
  const max = Math.max(...sizes);
  for (let p = 0; p < w * h; p++) if (mask[p] && sizes[label[p]] < max * 0.02) mask[p] = 0;
  return mask;
}

/** Magic-wand: flood from a point with a tolerance, setting mask to `value`. */
export function wandMask(src: HTMLCanvasElement, mask: Uint8ClampedArray, x0: number, y0: number, tolerance: number, value: number) {
  const { width: w, height: h } = src;
  const data = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const i0 = (Math.round(y0) * w + Math.round(x0)) * 4;
  const r = data[i0],
    g = data[i0 + 1],
    b = data[i0 + 2];
  const visited = new Uint8Array(w * h);
  const st = [Math.round(y0) * w + Math.round(x0)];
  while (st.length) {
    const p = st.pop()!;
    if (visited[p]) continue;
    visited[p] = 1;
    if (colorDist(data, p * 4, r, g, b) > tolerance) continue;
    mask[p] = value;
    const x = p % w,
      y = (p / w) | 0;
    if (x > 0) st.push(p - 1);
    if (x < w - 1) st.push(p + 1);
    if (y > 0) st.push(p - w);
    if (y < h - 1) st.push(p + w);
  }
}

export function brushMask(mask: Uint8ClampedArray, w: number, h: number, x: number, y: number, radius: number, value: number) {
  const r2 = radius * radius;
  for (let yy = Math.max(0, Math.floor(y - radius)); yy <= Math.min(h - 1, Math.ceil(y + radius)); yy++)
    for (let xx = Math.max(0, Math.floor(x - radius)); xx <= Math.min(w - 1, Math.ceil(x + radius)); xx++) {
      const d2 = (xx - x) ** 2 + (yy - y) ** 2;
      if (d2 > r2) continue;
      const soft = 1 - Math.max(0, (Math.sqrt(d2) - radius * 0.7) / (radius * 0.3));
      const p = yy * w + xx;
      mask[p] = value ? Math.max(mask[p], 255 * soft) : Math.min(mask[p], 255 * (1 - soft));
    }
}

/** Edge refine: shrink (erode) by n px then feather (box blur) the alpha. */
export function refineMask(mask: Uint8ClampedArray, w: number, h: number, shrink: number, feather: number): Uint8ClampedArray {
  let m = mask;
  for (let k = 0; k < shrink; k++) {
    const out = new Uint8ClampedArray(m);
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        out[p] = Math.min(m[p], m[p - 1], m[p + 1], m[p - w], m[p + w]);
      }
    m = out;
  }
  if (feather > 0) {
    const r = Math.round(feather);
    const tmp = new Float32Array(w * h);
    const out = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y++) {
      let acc = 0;
      for (let x = -r; x < w + r; x++) {
        const add = m[y * w + Math.min(w - 1, Math.max(0, x + r))];
        const sub = m[y * w + Math.min(w - 1, Math.max(0, x - r - 1))];
        acc += add - sub;
        if (x >= 0 && x < w) tmp[y * w + x] = acc / (2 * r + 1);
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y < h + r; y++) {
        const add = tmp[Math.min(h - 1, Math.max(0, y + r)) * w + x];
        const sub = tmp[Math.min(h - 1, Math.max(0, y - r - 1)) * w + x];
        acc += add - sub;
        if (y >= 0 && y < h) out[y * w + x] = acc / (2 * r + 1);
      }
    }
    // keep fully-transparent areas transparent so feathering only softens edges
    for (let p = 0; p < w * h; p++) out[p] = m[p] === 0 && out[p] < 128 ? Math.min(out[p], out[p]) : out[p];
    m = out;
  }
  return m;
}

export function applyMask(src: HTMLCanvasElement, mask: Uint8ClampedArray): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  for (let p = 0; p < mask.length; p++) img.data[p * 4 + 3] = Math.min(img.data[p * 4 + 3], mask[p]);
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Trim transparent borders so the cut-out fills its ornament. */
export function trimTransparent(src: HTMLCanvasElement, pad = 4): HTMLCanvasElement {
  const { width: w, height: h } = src;
  const d = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return src;
  return cropCanvas(src, { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 1 + pad * 2, h: y1 - y0 + 1 + pad * 2 });
}

/** Downscale and encode for storage: PNG keeps alpha; cap the edge to keep documents light. */
export function canvasToDataUrl(c: HTMLCanvasElement, maxEdge = 768): string {
  const k = Math.min(1, maxEdge / Math.max(c.width, c.height));
  if (k === 1) return c.toDataURL('image/png');
  const s = makeCanvas(c.width * k, c.height * k);
  const ctx = s.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, 0, 0, s.width, s.height);
  return s.toDataURL('image/png');
}

/** One-shot: file → cut-out PNG data URL (used by quick upload in the studios). */
export async function quickCutout(file: File, removeBg: boolean): Promise<string> {
  const c = await fileToCanvas(file, 1200);
  if (!removeBg) return canvasToDataUrl(c);
  const m = refineMask(autoMask(c, 40), c.width, c.height, 1, 1.5);
  return canvasToDataUrl(trimTransparent(applyMask(c, m)));
}
