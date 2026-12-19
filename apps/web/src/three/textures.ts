// Procedural canvas textures for the 3D room. Everything is painted at runtime — no external image files.
import * as THREE from 'three';
import { rng, shade } from '@cw/shared';

const cache = new Map<string, THREE.Texture>();

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function tex(key: string, make: () => HTMLCanvasElement, opts: { repeat?: [number, number]; srgb?: boolean; aniso?: number } = {}) {
  const hit = cache.get(key);
  if (hit) return hit;
  const t = new THREE.CanvasTexture(make());
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (opts.repeat) t.repeat.set(...opts.repeat);
  t.anisotropy = opts.aniso ?? 8;
  cache.set(key, t);
  return t;
}

function noise(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, seed = 1) {
  const r = rng(seed);
  const img = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * amount;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

// ------------------------------------------------------------------ walls
export function wallpaperTexture(kind: string, base: string) {
  return tex(`wall-${kind}-${base}`, () => {
    const [c, ctx] = canvas(512, 512);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);
    if (kind === 'stripes') {
      // Victorian stripe, as in the video: a broad sage band with pale damask sprigs, a narrow cream stripe with a
      // small dotted motif, pinstripes between them
      const sage = '#a2a573';
      const deep = '#7d8457';
      const pale = shade(base, 0.22);
      for (let x = 0; x < 512; x += 128) {
        ctx.fillStyle = sage;
        ctx.fillRect(x + 50, 0, 72, 512);
        ctx.fillStyle = deep;
        ctx.fillRect(x + 50, 0, 3, 512);
        ctx.fillRect(x + 119, 0, 3, 512);
        ctx.fillStyle = pale;
        ctx.fillRect(x + 44, 0, 2, 512);
        ctx.fillRect(x + 126, 0, 2, 512);
        for (let y = 0; y < 512; y += 64) {
          // damask sprig: a central drop with two curled leaves and a crown
          const cx = x + 86,
            cy = y + 32;
          ctx.fillStyle = '#e4d79c';
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 7, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          for (const sgn of [-1, 1]) {
            ctx.beginPath();
            ctx.ellipse(cx + sgn * 13, cy + 4, 5, 9, sgn * 0.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(cx + sgn * 8, cy - 15, 3.5, 6, -sgn * 0.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(cx, cy - 19, 3.5, 0, Math.PI * 2);
          ctx.arc(cx, cy + 17, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.fillStyle = sage;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 2.6, 5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // cream stripe: small ochre lozenges
        ctx.fillStyle = shade(base, -0.16);
        for (let y = 8; y < 512; y += 21.33) {
          ctx.beginPath();
          ctx.moveTo(x + 22, y - 5);
          ctx.lineTo(x + 26, y);
          ctx.lineTo(x + 22, y + 5);
          ctx.lineTo(x + 18, y);
          ctx.closePath();
          ctx.fill();
        }
      }
      noise(ctx, 512, 512, 10, 3);
    } else if (kind === 'damask') {
      ctx.fillStyle = shade(base, -0.18);
      for (let y = 0; y < 512; y += 128)
        for (let x = (y / 128) % 2 ? 64 : 0; x < 576; x += 128) {
          ctx.save();
          ctx.translate(x, y + 64);
          for (let k = 0; k < 4; k++) {
            ctx.rotate(Math.PI / 2);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.bezierCurveTo(14, -10, 22, -34, 0, -50);
            ctx.bezierCurveTo(-22, -34, -14, -10, 0, 0);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(0, 0, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      noise(ctx, 512, 512, 8, 5);
    } else if (kind === 'plaid') {
      const dark = shade(base, -0.45);
      const light = shade(base, 0.25);
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 512; i += 128) {
        ctx.fillStyle = dark;
        ctx.fillRect(i + 20, 0, 40, 512);
        ctx.fillRect(0, i + 20, 512, 40);
        ctx.fillStyle = '#1f4d3a';
        ctx.fillRect(i + 90, 0, 14, 512);
        ctx.fillRect(0, i + 90, 512, 14);
        ctx.fillStyle = light;
        ctx.fillRect(i + 70, 0, 3, 512);
        ctx.fillRect(0, i + 70, 512, 3);
      }
      ctx.globalAlpha = 1;
      noise(ctx, 512, 512, 10, 7);
    } else if (kind === 'wood') {
      woodPlanks(ctx, 512, 512, '#c79a6a', 6, true);
    } else {
      noise(ctx, 512, 512, 7, 9);
    }
    return c;
  });
}

function woodPlanks(ctx: CanvasRenderingContext2D, w: number, h: number, base: string, n: number, vertical: boolean, seed = 11) {
  const r = rng(seed);
  const size = (vertical ? w : h) / n;
  for (let i = 0; i < n; i++) {
    const tone = shade(base, (r() - 0.5) * 0.22);
    ctx.fillStyle = tone;
    if (vertical) ctx.fillRect(i * size, 0, size, h);
    else ctx.fillRect(0, i * size, w, size);
    ctx.strokeStyle = shade(tone, -0.18);
    ctx.globalAlpha = 0.35;
    for (let g = 0; g < 14; g++) {
      ctx.lineWidth = 0.6 + r() * 1.4;
      ctx.beginPath();
      const off = r() * size;
      for (let t = 0; t <= (vertical ? h : w); t += 16) {
        const wob = Math.sin(t * 0.02 + g + r()) * 2.5;
        if (vertical) ctx.lineTo(i * size + off + wob, t);
        else ctx.lineTo(t, i * size + off + wob);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = shade(base, -0.5);
    if (vertical) ctx.fillRect(i * size, 0, 2, h);
    else {
      ctx.fillRect(0, i * size, w, 2);
      // staggered end joints
      const jx = r() * w;
      ctx.fillRect(jx, i * size, 2, size);
    }
  }
  noise(ctx, w, h, 12, seed + 1);
}

export function floorTexture(kind: string) {
  return tex(`floor-${kind}`, () => {
    const [c, ctx] = canvas(1024, 1024);
    if (kind === 'tile') {
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          ctx.fillStyle = (x + y) % 2 ? '#e8e0d0' : '#2b2522';
          ctx.fillRect(x * 128, y * 128, 128, 128);
        }
      noise(ctx, 1024, 1024, 10, 2);
    } else woodPlanks(ctx, 1024, 1024, kind === 'walnut' ? '#7c2a0c' : '#9a6436', 8, false, kind === 'walnut' ? 21 : 13);
    return c;
  }, { repeat: [3, 3] });
}

// ------------------------------------------------------------------ rug
export function persianRugTexture() {
  return tex('rug-persian', () => {
    const W = 1024,
      H = 704;
    const [c, ctx] = canvas(W, H);
    const red = '#7a2e1e',
      deep = '#3e1a10',
      cream = '#cfae74',
      navy = '#2c2018',
      gold = '#b5853f';
    ctx.fillStyle = red;
    ctx.fillRect(0, 0, W, H);
    const band = (inset: number, width: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(inset + width / 2, inset + width / 2, W - inset * 2 - width, H - inset * 2 - width);
    };
    band(0, 34, '#a8835a');
    band(34, 10, cream);
    band(44, 46, deep);
    band(90, 8, gold);
    // border motifs
    ctx.fillStyle = cream;
    for (let x = 70; x < W - 50; x += 44) {
      diamond(ctx, x, 67, 10, 14);
      diamond(ctx, x, H - 67, 10, 14);
    }
    for (let y = 70; y < H - 50; y += 44) {
      diamond(ctx, 67, y, 14, 10);
      diamond(ctx, W - 67, y, 14, 10);
    }
    // field lattice
    ctx.strokeStyle = deep;
    ctx.lineWidth = 3;
    for (let x = 110; x < W - 100; x += 56)
      for (let y = 110; y < H - 100; y += 56) {
        ctx.beginPath();
        ctx.moveTo(x, y - 18);
        ctx.lineTo(x + 18, y);
        ctx.lineTo(x, y + 18);
        ctx.lineTo(x - 18, y);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = (x + y) % 3 ? gold : cream;
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    // central medallion
    ctx.save();
    ctx.translate(W / 2, H / 2);
    for (const [r, col] of [
      [190, navy],
      [170, cream],
      [150, deep],
      [100, gold],
      [80, red],
      [40, navy],
    ] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let k = 0; k <= 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const rr = r * (k % 2 ? 0.82 : 1);
        ctx.lineTo(Math.cos(a) * rr * 1.35, Math.sin(a) * rr * 0.9);
      }
      ctx.fill();
    }
    ctx.restore();
    noise(ctx, W, H, 26, 4);
    return c;
  }, { aniso: 16 });
}

export function roundRugTexture() {
  return tex('rug-round', () => {
    const [c, ctx] = canvas(512, 512);
    const rings = ['#e9e2d2', '#c9bfa8', '#e9e2d2', '#8a2a2a', '#e9e2d2', '#2e5a3e', '#e9e2d2'];
    rings.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(256, 256, 256 - i * 34, 0, Math.PI * 2);
      ctx.fill();
    });
    noise(ctx, 512, 512, 22, 6);
    return c;
  });
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x - w, y);
  ctx.closePath();
  ctx.fill();
}

// ------------------------------------------------------------------ brick
export function brickTexture(kind: 'red' | 'brown' = 'red') {
  return tex(`brick-${kind}`, () => {
    const [c, ctx] = canvas(1024, 1024);
    const brown = kind === 'brown'; // the video's fireplace: small dark-brown courses with sandy joints
    ctx.fillStyle = brown ? '#b08a5c' : '#c0a688';
    ctx.fillRect(0, 0, 1024, 1024);
    const r = rng(77);
    const bh = brown ? 32 : 64,
      bw = brown ? 1024 / 14 : 1024 / 7;
    const gap = brown ? 2.5 : 4;
    const tones = brown ? ['#88582f', '#7b4c27', '#946236', '#6e4321', '#82552b'] : ['#97453a', '#8f3c32', '#a55243', '#85372d', '#9b4b3c'];
    for (let row = 0; row < 1024 / bh; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let k = -1; k <= 1024 / bw; k++) {
        const n = (k + 1024) % Math.round(1024 / bw); // same brick on both sides of the tiling seam
        const base = shade(tones[(n * 7 + row * 3) % 5], (((n * 13 + row * 5) % 9) - 4) * 0.018);
        const x = k * bw + off;
        ctx.fillStyle = base;
        ctx.fillRect(x + gap, row * bh + gap, bw - gap * 2, bh - gap * 2);
        ctx.fillStyle = shade(base, 0.1);
        ctx.fillRect(x + gap, row * bh + gap, bw - gap * 2, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        ctx.fillRect(x + gap, (row + 1) * bh - gap - 3, bw - gap * 2, 3);
        for (let q = 0; q < 6; q++) ctx.fillRect(x + 8 + r() * (bw - 18), row * bh + 6 + r() * (bh - 12), 4, 2.5);
      }
    }
    noise(ctx, 1024, 1024, 18, 8);
    return c;
  });
}

// ------------------------------------------------------------------ fabric
/**
 * Velvet nap, near-white so the material colour tints it (a coloured map multiplied by the same colour went
 * almost black-red). Fine vertical streaks only; the big light/dark folds come from the drape geometry.
 */
export function velvetTexture() {
  return tex('velvet-nap', () => {
    const [c, ctx] = canvas(256, 256);
    ctx.fillStyle = '#d6d6d6';
    ctx.fillRect(0, 0, 256, 256);
    const r = rng(7);
    for (let x = 0; x < 256; x++) {
      const v = 200 + Math.round((r() - 0.5) * 30);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(x, 0, 1, 256);
    }
    ctx.globalAlpha = 1;
    noise(ctx, 256, 256, 10, 12);
    return c;
  }, { repeat: [3, 1] });
}

export function fabricTexture(color: string) {
  return tex(`fabric-${color}`, () => {
    const [c, ctx] = canvas(128, 128);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 128, 128);
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#000';
    for (let i = 0; i < 128; i += 2) ctx.fillRect(0, i, 128, 1);
    ctx.globalAlpha = 1;
    noise(ctx, 128, 128, 16, 14);
    return c;
  }, { repeat: [4, 4] });
}

// ------------------------------------------------------------------ foliage
/**
 * A fir branch "card": a flat frond with paired side shoots that shorten toward the tip, alpha-cut.
 * Drawn pointing up (+y = tip) so it maps onto plane geometry along the branch. Needles are dark near the stem
 * and light at the ends, which is what separates one bough from the next once they overlap.
 */
export function needleCardTexture(variant = 0) {
  return tex(`needles-${variant}`, () => {
    const W = 512,
      H = 704;
    const [c, ctx] = canvas(W, H);
    const r = rng(101 + variant * 17);
    ctx.lineCap = 'round';
    const shoot = (x0: number, y0: number, x1: number, y1: number, len: number) => {
      const total = Math.hypot(x1 - x0, y1 - y0);
      const along = Math.atan2(y1 - y0, x1 - x0);
      const steps = Math.floor(total / 3.2);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t;
        const l0 = len * (t > 0.82 ? 1 - (t - 0.82) * 2.6 : 0.8 + t * 0.25);
        const height = 1 - y / H; // 0 stem → 1 tip of the whole frond
        for (const side of [-1, 1]) {
          const a = along + side * (0.62 + r() * 0.5) * (1 - t * 0.35);
          const l = l0 * (0.8 + r() * 0.4);
          const ex = x + Math.cos(a) * l,
            ey = y + Math.sin(a) * l;
          // neutral luminance; the material colour (needle colour) tints it
          const tone = Math.min(1, (0.34 + 0.4 * height + 0.22 * t) * (0.78 + r() * 0.44));
          const v = Math.round(255 * tone);
          ctx.strokeStyle = `rgb(${v},${Math.min(255, v + 8)},${Math.max(0, v - 34)})`;
          ctx.lineWidth = 2 + r() * 1.2;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo((x + ex) / 2 + (r() - 0.5) * 4, (y + ey) / 2 + 2, ex, ey);
          ctx.stroke();
        }
      }
    };
    const mx = W / 2;
    const pairs = 7;
    for (let k = 0; k < pairs; k++) {
      const t = k / pairs;
      const y = H * (0.88 - t * 0.74);
      const reach = W * (0.43 - t * 0.27);
      for (const side of [-1, 1]) {
        const ex = mx + side * reach * (0.86 + r() * 0.22);
        const ey = y - reach * (0.62 + r() * 0.22);
        shoot(mx, y + r() * 14, Math.max(18, Math.min(W - 18, ex)), ey, 30 - t * 6);
      }
    }
    shoot(mx, H * 0.99, mx + (r() - 0.5) * 8, H * 0.045, 34);
    ctx.strokeStyle = '#4c4032';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(mx, H);
    ctx.lineTo(mx, H * 0.3);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return c;
  }, { aniso: 8 });
}

/** Needles packed edge to edge, for the volume behind the branches: any gap shows more needles, never a dark hole. */
export function foliageFillTexture() {
  return tex('needles-fill', () => {
    const [c, ctx] = canvas(512, 512);
    ctx.fillStyle = '#6a6e5c';
    ctx.fillRect(0, 0, 512, 512);
    const r = rng(404);
    for (let i = 0; i < 90; i++) {
      const img = needleCardTexture(i % 2).image as HTMLCanvasElement;
      const x = r() * 512,
        y = r() * 512,
        a = Math.PI + (r() - 0.5) * 1.3;
      // repeated across the edges so the tiling shows no seam
      for (const dx of [-512, 0, 512])
        for (const dy of [-512, 0, 512]) {
          ctx.save();
          ctx.translate(x + dx, y + dy);
          ctx.rotate(a);
          ctx.drawImage(img, -55, -75, 110, 150);
          ctx.restore();
        }
    }
    return c;
  }, { repeat: [7, 3], aniso: 4 });
}

export function frostedNeedleTexture(variant = 0) {
  return tex(`needles-frost-${variant}`, () => {
    const src = needleCardTexture(variant).image as HTMLCanvasElement;
    const [c, ctx] = canvas(src.width, src.height);
    ctx.drawImage(src, 0, 0);
    const r = rng(303 + variant);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 620; i++) {
      ctx.beginPath();
      ctx.arc(r() * c.width, r() * c.height * 0.7, 1.5 + r() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  }, { aniso: 4 });
}

// ------------------------------------------------------------------ window view
export function windowViewTexture(time: 'night' | 'dusk' | 'day') {
  return tex(`window-${time}`, () => {
    const W = 512,
      H = 640;
    const [c, ctx] = canvas(W, H);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    if (time === 'night') {
      sky.addColorStop(0, '#0c1746');
      sky.addColorStop(1, '#20418a');
    } else if (time === 'dusk') {
      sky.addColorStop(0, '#2b3a6b');
      sky.addColorStop(0.6, '#c9708a');
      sky.addColorStop(1, '#f4b483');
    } else {
      sky.addColorStop(0, '#8fb7e0');
      sky.addColorStop(1, '#dfeaf5');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    const r = rng(55);
    if (time !== 'day') {
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 90; i++) {
        ctx.globalAlpha = 0.3 + r() * 0.7;
        ctx.fillRect(r() * W, r() * H * 0.55, 1.6, 1.6);
      }
      ctx.globalAlpha = 1;
      // moon with halo
      const mx = W * 0.36,
        my = H * 0.33;
      const halo = ctx.createRadialGradient(mx, my, 10, mx, my, 90);
      halo.addColorStop(0, 'rgba(255,248,220,0.6)');
      halo.addColorStop(1, 'rgba(255,248,220,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff6d6';
      ctx.beginPath();
      ctx.arc(mx, my, 30, 0, Math.PI * 2);
      ctx.fill();
    }
    // far hills
    ctx.fillStyle = time === 'day' ? '#c7d8ea' : '#2c3f6e';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.62);
    for (let x = 0; x <= W; x += 32) ctx.lineTo(x, H * 0.6 - Math.sin(x * 0.012) * 26 - r() * 8);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
    // two rows of small houses; snow lies along the roof edges, as in the video
    const village = (count: number, baseY: number, size: number, wall: string, roof: string, lit: string, seed: number) => {
      const q = rng(seed);
      for (let k = 0; k < count; k++) {
        const w = W * size * (0.85 + q() * 0.35);
        const x = ((k + 0.15 + q() * 0.3) / count) * W - w * 0.2;
        const y = H * baseY + q() * H * 0.035;
        const rise = w * (0.48 + q() * 0.16);
        ctx.fillStyle = wall;
        ctx.fillRect(x, y, w, H * 0.3);
        ctx.fillStyle = roof;
        ctx.beginPath();
        ctx.moveTo(x - w * 0.12, y + 4);
        ctx.lineTo(x + w / 2, y - rise);
        ctx.lineTo(x + w * 1.12, y + 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(x + w * 0.7, y - rise * 0.86, w * 0.12, rise * 0.62); // chimney
        ctx.strokeStyle = '#f4f8ff';
        ctx.lineWidth = Math.max(5, w * 0.085);
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x - w * 0.12, y + 2);
        ctx.lineTo(x + w / 2, y - rise);
        ctx.lineTo(x + w * 1.12, y + 2);
        ctx.stroke();
        ctx.fillStyle = lit;
        for (let m = 0; m < 2; m++) if (q() > 0.18) ctx.fillRect(x + w * (0.18 + m * 0.4), y + w * 0.24, w * 0.22, w * 0.27);
      }
    };
    const day = time === 'day';
    village(6, 0.56, 0.13, day ? '#a99a8c' : '#18244c', day ? '#8f8378' : '#16224a', day ? '#c4d6e6' : '#e9b65e', 61);
    village(3, 0.67, 0.27, day ? '#7d6a5a' : '#121b3a', day ? '#675548' : '#0d142c', day ? '#a9c3dc' : '#ffd27a', 62);
    // snowy foreground
    ctx.fillStyle = '#eef4ff';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.86);
    for (let x = 0; x <= W; x += 24) ctx.lineTo(x, H * 0.86 - Math.sin(x * 0.02) * 10);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
    // dark fir silhouettes
    ctx.fillStyle = time === 'day' ? '#2d5e55' : '#0f1a2e';
    for (const fx of [0.14, 0.58, 0.95]) {
      const x = fx * W,
        y = H * 0.88;
      ctx.beginPath();
      ctx.moveTo(x, y - 120);
      ctx.lineTo(x + 34, y);
      ctx.lineTo(x - 34, y);
      ctx.fill();
    }
    return c;
  }, { aniso: 4 });
}

// ------------------------------------------------------------------ gifts
export function giftPaperTexture(color: string, pattern: string) {
  return tex(`gift-${color}-${pattern}`, () => {
    const [c, ctx] = canvas(256, 256);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 256, 256);
    const light = shade(color, 0.45);
    const dark = shade(color, -0.35);
    if (pattern === 'stripes') {
      ctx.fillStyle = light;
      for (let i = -256; i < 512; i += 40) {
        ctx.save();
        ctx.translate(i, 0);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(0, -400, 14, 900);
        ctx.restore();
      }
    } else if (pattern === 'dots') {
      ctx.fillStyle = '#f4ebdd';
      for (let y = 10; y < 256; y += 32) for (let x = (y / 32) % 2 ? 26 : 10; x < 256; x += 32) ctx.beginPath(), ctx.arc(x, y, 5, 0, Math.PI * 2), ctx.fill();
    } else if (pattern === 'plaid') {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = dark;
      for (let i = 0; i < 256; i += 64) {
        ctx.fillRect(i + 8, 0, 22, 256);
        ctx.fillRect(0, i + 8, 256, 22);
      }
      ctx.fillStyle = '#e0b040';
      for (let i = 0; i < 256; i += 64) {
        ctx.fillRect(i + 44, 0, 3, 256);
        ctx.fillRect(0, i + 44, 256, 3);
      }
      ctx.globalAlpha = 1;
    } else if (pattern === 'stars') {
      ctx.fillStyle = '#f1d58a';
      const r = rng(9);
      for (let i = 0; i < 26; i++) star(ctx, r() * 256, r() * 256, 7, 3);
    }
    noise(ctx, 256, 256, 10, 15);
    return c;
  });
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r : R;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.fill();
}

export function skirtTexture(color: string) {
  return tex(`skirt-${color}`, () => {
    const [c, ctx] = canvas(256, 256);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = shade(color, 0.3);
    ctx.lineWidth = 2;
    for (let i = 0; i < 256; i += 18) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      for (let x = 0; x <= 256; x += 16) ctx.lineTo(x, i + (x / 16) % 2 * 6);
      ctx.stroke();
    }
    noise(ctx, 256, 256, 16, 16);
    return c;
  }, { repeat: [3, 3] });
}

export function svgToCanvasTexture(svgText: string, size = 512): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const [c, ctx] = canvas(size, Math.round((size * img.height) / img.width) || size);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      resolve(t);
    };
    img.onerror = reject;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText);
  });
}
