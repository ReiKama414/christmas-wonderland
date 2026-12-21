// Pure canvas renderer for 2D documents: used for exports, thumbnails and video frames.
// Deterministic for a given `time`, independent of the Konva editor.
import { fontName } from '../lib/fonts';
import { assetDataUrl, rng, type Doc2D, type Node2D, type PublicMessage } from '@cw/shared';
import { loadImage, makeCanvas, ornamentThumb, svgDataUrl } from '../lib/compose';
import { lightPath, sceneSvg, themeOf, treeSvg } from './painters';

export interface Prepared2D {
  doc: Doc2D;
  scene: HTMLImageElement;
  tree: HTMLImageElement | null;
  images: Map<string, HTMLImageElement>;
  wishes: { msg: PublicMessage; img: HTMLImageElement }[];
}

export const TREE_W = 600;
export const TREE_H = 760;

export function treeRect(doc: Doc2D) {
  const s = (doc.width / 1080) * doc.tree.scale;
  const w = TREE_W * s,
    h = TREE_H * s;
  return { x: doc.tree.x * doc.width - w / 2, y: doc.tree.y * doc.height - h * 0.98, w, h };
}

function nodeSrc(n: Node2D): string | null {
  if (n.type === 'sticker') return assetDataUrl(n.assetId);
  if (n.type === 'image') return n.src;
  return null;
}

export async function prepare2D(doc: Doc2D, messages: PublicMessage[] = []): Promise<Prepared2D> {
  const scene = await loadImage(svgDataUrl(sceneSvg(doc.background, doc.themeId, doc.width, doc.height)));
  const tree = doc.tree.show ? await loadImage(svgDataUrl(treeSvg(doc.tree, doc.themeId, TREE_W, TREE_H))) : null;
  const images = new Map<string, HTMLImageElement>();
  const walk = async (nodes: Node2D[]) => {
    for (const n of nodes) {
      if (n.type === 'group') await walk(n.children);
      const src = nodeSrc(n);
      if (src && !images.has(src)) images.set(src, await loadImage(src).catch(() => loadImage(svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'))));
    }
  };
  await walk(doc.nodes);
  const wishes: Prepared2D['wishes'] = [];
  for (const m of messages) {
    const src = await wishSrc(m);
    if (src) wishes.push({ msg: m, img: await loadImage(src) });
  }
  return { doc, scene, tree, images, wishes };
}

export async function wishSrc(m: PublicMessage): Promise<string | null> {
  const p = m.placement;
  if (!p) return null;
  if (p.design) return ornamentThumb(p.design, 200);
  if (p.assetId) return assetDataUrl(p.assetId);
  return assetDataUrl('bauble-red-plain') ?? null;
}

function drawNode(g: CanvasRenderingContext2D, n: Node2D, imgs: Map<string, HTMLImageElement>) {
  if (n.hidden) return;
  g.save();
  g.translate(n.x, n.y);
  g.rotate((n.rotation * Math.PI) / 180);
  g.scale(n.scaleX, n.scaleY);
  g.globalAlpha *= n.opacity;
  if (n.type === 'group') n.children.forEach((c) => drawNode(g, c, imgs));
  else if (n.type === 'text') {
    g.font = `${n.fontSize}px "${fontName(n.fontFamily)}", "Huninn", sans-serif`;
    g.textBaseline = 'top';
    g.textAlign = n.align;
    const x = n.align === 'center' ? n.width / 2 : n.align === 'right' ? n.width : 0;
    n.text.split('\n').forEach((line, i) => {
      if (n.strokeWidth > 0) {
        g.lineWidth = n.strokeWidth * 2;
        g.strokeStyle = n.stroke;
        g.lineJoin = 'round';
        g.strokeText(line, x, i * n.fontSize * 1.2, n.width);
      }
      g.fillStyle = n.fill;
      g.fillText(line, x, i * n.fontSize * 1.2, n.width);
    });
  } else {
    const src = nodeSrc(n);
    const img = src ? imgs.get(src) : null;
    if (img) g.drawImage(img, 0, 0, n.width, n.height);
  }
  g.restore();
}

/** Draws the document in doc coordinates (caller scales). */
export function draw2D(g: CanvasRenderingContext2D, p: Prepared2D, time: number, opts: { transparent?: boolean; card?: boolean } = {}) {
  const { doc } = p;
  if (!opts.transparent) g.drawImage(p.scene, 0, 0, doc.width, doc.height);
  const tr = treeRect(doc);
  if (p.tree) g.drawImage(p.tree, tr.x, tr.y, tr.w, tr.h);
  if (doc.lights.enabled && doc.tree.show) drawLights(g, doc, time);
  doc.nodes.forEach((n) => drawNode(g, n, p.images));
  for (const { msg, img } of p.wishes) {
    const pl = msg.placement!;
    const s = 110 * (pl.scale ?? 1) * (doc.width / 1080);
    g.drawImage(img, (pl.x ?? 0.5) * doc.width - s / 2, (pl.y ?? 0.5) * doc.height - s / 2, s, s);
  }
  if (doc.snow.enabled) drawSnow(g, doc, time);
  if (doc.card.enabled && opts.card !== false) drawCard(g, doc);
}

export function drawLights(g: CanvasRenderingContext2D, doc: Doc2D, time: number) {
  const tr = treeRect(doc);
  const pts = lightPath(doc.tree, TREE_W, TREE_H, doc.lights.count);
  const k = tr.w / TREE_W;
  g.save();
  g.strokeStyle = 'rgba(40,30,20,0.55)';
  g.lineWidth = 1.5 * k;
  g.beginPath();
  pts.forEach((pt, i) => (i ? g.lineTo(tr.x + pt.x * k, tr.y + pt.y * k) : g.moveTo(tr.x + pt.x * k, tr.y + pt.y * k)));
  g.stroke();
  pts.forEach((pt, i) => {
    const c = doc.lights.colors[i % doc.lights.colors.length] ?? '#ffe9a0';
    const on = 0.55 + 0.45 * Math.sin(time * 3 * doc.lights.speed + i * 1.7);
    const x = tr.x + pt.x * k,
      y = tr.y + pt.y * k;
    const rad = g.createRadialGradient(x, y, 0, x, y, 16 * k);
    rad.addColorStop(0, c);
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalAlpha = 0.5 * on;
    g.fillStyle = rad;
    g.beginPath();
    g.arc(x, y, 16 * k, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.65 + 0.35 * on;
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y + 2 * k, 4.5 * k, 6 * k, 0, 0, Math.PI * 2);
    g.fill();
  });
  g.restore();
}

export function drawSnow(g: CanvasRenderingContext2D, doc: Doc2D, time: number) {
  const th = themeOf(doc.themeId);
  const n = Math.round(40 + doc.snow.density * 220);
  const r = rng(99);
  g.save();
  g.fillStyle = th.snowColor;
  for (let i = 0; i < n; i++) {
    const x0 = r() * doc.width,
      sp = (0.4 + r() * 0.8) * doc.snow.speed,
      size = 1.5 + r() * 4,
      ph = r() * 1000;
    const y = (((r() * doc.height + time * 60 * sp) % (doc.height + 20)) + doc.height + 20) % (doc.height + 20) - 10;
    const x = x0 + Math.sin((time + ph) * 0.8 * sp) * 18;
    g.globalAlpha = 0.55 + (size / 5.5) * 0.4;
    g.beginPath();
    g.arc(x, y, size * (doc.width / 1080), 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

export function drawCard(g: CanvasRenderingContext2D, doc: Doc2D) {
  const c = doc.card;
  const th = themeOf(doc.themeId);
  const W = doc.width,
    H = doc.height;
  const bw = W * 0.84,
    bh = H * 0.2;
  const x = (W - bw) / 2,
    y = H - bh - H * 0.03;
  g.save();
  g.fillStyle = th.palette.paper;
  g.strokeStyle = th.palette.ink;
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(x, y, bw, bh, 22);
  g.fill();
  g.stroke();
  g.fillStyle = th.palette.ink;
  g.textAlign = 'center';
  g.textBaseline = 'top';
  g.font = `${Math.round(H * 0.04)}px "${fontName(c.font)}", "Huninn", sans-serif`;
  g.fillText(c.title, W / 2, y + bh * 0.1, bw * 0.92);
  g.font = `${Math.round(H * 0.02)}px "Nunito", "Huninn", sans-serif`;
  c.message
    .split('\n')
    .slice(0, 3)
    .forEach((l, i) => g.fillText(l, W / 2, y + bh * 0.44 + i * H * 0.026, bw * 0.92));
  if (c.signature) {
    g.textAlign = 'right';
    g.font = `${Math.round(H * 0.022)}px "${fontName(c.font)}", "Huninn", sans-serif`;
    g.fillText('— ' + c.signature, x + bw - 24, y + bh - H * 0.035);
  }
  g.restore();
}

/** Render into an output canvas of arbitrary size: blurred cover background + contained artwork. */
export function renderOutput(p: Prepared2D, W: number, H: number, time: number, opts: { transparent?: boolean; zoom?: number; panY?: number } = {}) {
  const out = makeCanvas(W, H);
  const g = out.getContext('2d')!;
  const { doc } = p;
  const contain = Math.min(W / doc.width, H / doc.height) * (opts.zoom ?? 1);
  if (!opts.transparent && Math.abs(W / H - doc.width / doc.height) > 0.01) {
    const cover = Math.max(W / doc.width, H / doc.height);
    g.save();
    g.filter = 'blur(24px) brightness(0.85)';
    g.translate((W - doc.width * cover) / 2, (H - doc.height * cover) / 2);
    g.scale(cover, cover);
    g.drawImage(p.scene, 0, 0, doc.width, doc.height);
    g.restore();
  }
  g.save();
  const ox = (W - doc.width * contain) / 2;
  const oy = (H - doc.height * contain) / 2 + (opts.panY ?? 0) * (doc.height * contain - H) * -0.5;
  g.translate(ox, oy);
  g.scale(contain, contain);
  draw2D(g, p, time, { transparent: opts.transparent });
  g.restore();
  return out;
}

export function pathTransform(path: string, t: number) {
  const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  switch (path) {
    case 'zoom':
      return { zoom: 1 + 0.25 * e, panY: 0 };
    case 'pan':
      return { zoom: 1.35, panY: -1 + 2 * e };
    case 'pullback':
      return { zoom: 1.3 - 0.3 * e, panY: 0 };
    default:
      return { zoom: 1, panY: 0 };
  }
}
