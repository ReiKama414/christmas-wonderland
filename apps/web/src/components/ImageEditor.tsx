import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n';
import { loadImage, makeCanvas, strokeSilhouette } from '../lib/compose';
import { applyMask, autoMask, brushMask, canvasToDataUrl, cropCanvas, refineMask, trimTransparent, wandMask } from '../lib/imageproc';
import { ColorRow, Icon, Segmented, Slider } from './ui';

type Tool = 'crop' | 'erase' | 'restore' | 'wandErase' | 'wandRestore';

export interface ImageEditResult {
  dataUrl: string;
}

/**
 * Cut-out editor: crop, automatic background removal, magic wand, erase/restore brush,
 * edge shrink/feather and outline stroke. Everything runs locally on a canvas.
 */
export function ImageEditor({ source, onDone, onCancel, compact }: { source: string | HTMLCanvasElement; onDone: (r: ImageEditResult) => void; onCancel?: () => void; compact?: boolean }) {
  const t = useT();
  const [base, setBase] = useState<HTMLCanvasElement | null>(null);
  const maskRef = useRef<Uint8ClampedArray | null>(null);
  const [rev, setRev] = useState(0);
  const [tool, setTool] = useState<Tool>('erase');
  const [brush, setBrush] = useState(22);
  const [tolerance, setTolerance] = useState(38);
  const [shrink, setShrink] = useState(0);
  const [feather, setFeather] = useState(1);
  const [stroke, setStroke] = useState(0);
  const [strokeColor, setStrokeColor] = useState('#ffffff');
  const [crop, setCrop] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const history = useRef<Uint8ClampedArray[]>([]);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    (async () => {
      let c: HTMLCanvasElement;
      if (typeof source === 'string') {
        const img = await loadImage(source);
        const k = Math.min(1, 1400 / Math.max(img.naturalWidth || 512, img.naturalHeight || 512));
        c = makeCanvas((img.naturalWidth || 512) * k, (img.naturalHeight || 512) * k);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      } else c = source;
      maskRef.current = new Uint8ClampedArray(c.width * c.height).fill(255);
      // respect existing transparency
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < c.width * c.height; i++) if (d[i * 4 + 3] < 10) maskRef.current[i] = 0;
      history.current = [];
      setBase(c);
      setRev((r) => r + 1);
    })();
  }, [source]);

  const result = () => {
    if (!base || !maskRef.current) return null;
    const m = shrink || feather ? refineMask(maskRef.current, base.width, base.height, shrink, feather) : maskRef.current;
    let out = applyMask(base, m);
    if (stroke > 0) out = strokeSilhouette(out, stroke, strokeColor);
    return out;
  };

  // redraw preview
  useEffect(() => {
    const c = view.current;
    if (!c || !base) return;
    const out = result();
    if (!out) return;
    c.width = out.width;
    c.height = out.height;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    // checkerboard to show transparency
    const s = Math.max(8, Math.round(out.width / 40));
    for (let y = 0; y < c.height; y += s) for (let x = 0; x < c.width; x += s) {
      g.fillStyle = (x / s + y / s) % 2 ? '#e9e2d2' : '#fbf6ea';
      g.fillRect(x, y, s, s);
    }
    g.drawImage(out, 0, 0);
    if (crop) {
      g.fillStyle = 'rgba(21,16,12,0.55)';
      g.fillRect(0, 0, c.width, crop.y);
      g.fillRect(0, crop.y + crop.h, c.width, c.height - crop.y - crop.h);
      g.fillRect(0, crop.y, crop.x, crop.h);
      g.fillRect(crop.x + crop.w, crop.y, c.width - crop.x - crop.w, crop.h);
      g.strokeStyle = '#d9a441';
      g.lineWidth = Math.max(2, c.width / 300);
      g.setLineDash([10, 6]);
      g.strokeRect(crop.x, crop.y, crop.w, crop.h);
    }
  }, [rev, base, shrink, feather, stroke, strokeColor, crop]);

  const toImage = (e: React.PointerEvent) => {
    const c = view.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };
  const pushHistory = () => {
    if (maskRef.current) history.current = [...history.current.slice(-15), new Uint8ClampedArray(maskRef.current)];
  };
  const paint = (p: { x: number; y: number }) => {
    if (!base || !maskRef.current) return;
    const k = base.width / (view.current?.getBoundingClientRect().width || base.width);
    brushMask(maskRef.current, base.width, base.height, p.x, p.y, brush * k, tool === 'restore' ? 255 : 0);
    setRev((r) => r + 1);
  };
  const down = (e: React.PointerEvent) => {
    if (!base || !maskRef.current) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const p = toImage(e);
    drag.current = p;
    if (tool === 'crop') setCrop({ x: p.x, y: p.y, w: 1, h: 1 });
    else if (tool === 'wandErase' || tool === 'wandRestore') {
      pushHistory();
      wandMask(base, maskRef.current, p.x, p.y, tolerance, tool === 'wandRestore' ? 255 : 0);
      setRev((r) => r + 1);
      drag.current = null;
    } else {
      pushHistory();
      paint(p);
    }
  };
  const move = (e: React.PointerEvent) => {
    const s = drag.current;
    if (!s) return;
    const p = toImage(e);
    if (tool === 'crop') setCrop({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
    else paint(p);
  };
  const up = () => (drag.current = null);

  const applyCrop = () => {
    if (!base || !crop || crop.w < 8 || crop.h < 8 || !maskRef.current) return;
    const nb = cropCanvas(base, crop);
    const nm = new Uint8ClampedArray(nb.width * nb.height);
    const x0 = Math.round(crop.x),
      y0 = Math.round(crop.y);
    for (let y = 0; y < nb.height; y++) for (let x = 0; x < nb.width; x++) nm[y * nb.width + x] = maskRef.current[(y + y0) * base.width + (x + x0)] ?? 0;
    maskRef.current = nm;
    history.current = [];
    setCrop(null);
    setBase(nb);
    setRev((r) => r + 1);
  };
  const auto = () => {
    if (!base) return;
    pushHistory();
    maskRef.current = autoMask(base, tolerance);
    setRev((r) => r + 1);
  };
  const undo = () => {
    const prev = history.current.pop();
    if (prev && base && prev.length === base.width * base.height) {
      maskRef.current = prev;
      setRev((r) => r + 1);
    }
  };
  const reset = () => {
    if (!base) return;
    pushHistory();
    maskRef.current = new Uint8ClampedArray(base.width * base.height).fill(255);
    setRev((r) => r + 1);
  };
  const done = () => {
    const out = result();
    if (out) onDone({ dataUrl: canvasToDataUrl(trimTransparent(out, Math.ceil(stroke) + 4), 900) });
  };

  const tools: { value: Tool; label: string }[] = [
    { value: 'crop', label: t('crop') },
    { value: 'erase', label: t('brushErase') },
    { value: 'restore', label: t('brushRestore') },
    { value: 'wandErase', label: '✦ ' + t('brushErase') },
    { value: 'wandRestore', label: '✦ ' + t('brushRestore') },
  ];
  return (
    <div className={`grid gap-4 ${compact ? '' : 'lg:grid-cols-[1fr_280px]'}`} data-testid="image-editor">
      <div className="flex min-h-[260px] items-center justify-center rounded-xl border-2 border-ink bg-cream p-2">
        {base ? (
          <canvas ref={view} className="max-h-[56vh] max-w-full touch-none" style={{ cursor: tool === 'crop' ? 'crosshair' : 'cell' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="image-editor-canvas" />
        ) : (
          <span className="animate-pulse text-sm font-bold">…</span>
        )}
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-gold" onClick={auto} data-testid="auto-remove-bg">
            <Icon name="wand" /> {t('autoRemoveBg')}
          </button>
          <button className="btn btn-icon" onClick={undo} aria-label={t('undo')}>
            <Icon name="undo" />
          </button>
          <button className="btn btn-icon" onClick={reset} aria-label={t('reset')}>
            <Icon name="refresh" />
          </button>
        </div>
        <Segmented label={t('tools')} value={tool} options={tools} onChange={(v) => (setTool(v), v !== 'crop' && setCrop(null))} />
        {tool === 'crop' && (
          <button className="btn btn-pine w-full justify-center" disabled={!crop} onClick={applyCrop} data-testid="apply-crop">
            <Icon name="crop" /> {t('apply')}
          </button>
        )}
        {(tool === 'erase' || tool === 'restore') && <Slider label={t('brushSize')} value={brush} min={4} max={80} step={1} onChange={setBrush} />}
        <Slider label={t('tolerance')} value={tolerance} min={5} max={120} step={1} onChange={setTolerance} />
        <Slider label={t('shrink')} value={shrink} min={0} max={6} step={1} onChange={setShrink} />
        <Slider label={t('feather')} value={feather} min={0} max={6} step={0.5} onChange={setFeather} />
        <Slider label={t('stroke')} value={stroke} min={0} max={30} step={1} onChange={setStroke} testId="image-stroke" />
        {stroke > 0 && <ColorRow label={t('color')} value={strokeColor} onChange={setStrokeColor} swatches={['#ffffff', '#2a1c14', '#c8102e', '#d4a72c', '#1e6b47']} />}
        <div className="flex gap-2 pt-1">
          {onCancel && (
            <button className="btn flex-1 justify-center" onClick={onCancel}>
              {t('cancel')}
            </button>
          )}
          <button className="btn btn-primary flex-1 justify-center" onClick={done} data-testid="image-editor-done">
            {t('apply')}
          </button>
        </div>
      </div>
    </div>
  );
}
