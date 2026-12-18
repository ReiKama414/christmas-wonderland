import { useEffect, useMemo, useRef, useState } from 'react';
import { useOpt, useT } from '../i18n';
import { maxExportEdge } from '../lib/device';
import { canvasToBlob, flatten, renderVideo, sizeFor, videoCapabilities, type Overlay, type Ratio, type ResTier } from '../lib/exporter';
import { makeCanvas } from '../lib/compose';
import { downloadBlob, exportJson, importJson } from '../lib/works';
import type { LocalWork } from '../lib/idb';
import { Icon, Modal, Segmented, Slider, toast } from './ui';

export interface ExportAdapter {
  still: (o: { width: number; height: number; transparent: boolean }) => Promise<HTMLCanvasElement>;
  beginVideo: (o: { width: number; height: number }) => void | Promise<void>;
  frame: (o: { path: string; t: number; time: number }) => CanvasImageSource;
  endVideo: () => void;
  paths: { value: string; label: string }[];
}

type Tab = 'image' | 'video' | 'ecard' | 'json';

export function ExportDialog({ open, onClose, adapter, work, onImported, defaultTitle }: { open: boolean; onClose: () => void; adapter: ExportAdapter; work: LocalWork | null; onImported?: (w: LocalWork) => void; defaultTitle: string }) {
  const t = useT();
  const opt = useOpt();
  const [tab, setTab] = useState<Tab>('image');
  const maxEdge = useMemo(() => (open ? maxExportEdge() : 3840), [open]);
  const [ratio, setRatio] = useState<Ratio>('16:9');
  const [tier, setTier] = useState<ResTier>('1080');
  const [custom, setCustom] = useState({ w: 1600, h: 1200 });
  const [format, setFormat] = useState<'png' | 'jpg'>('png');
  const [transparent, setTransparent] = useState(false);
  const [vFormat, setVFormat] = useState<'mp4' | 'webm' | 'gif'>('mp4');
  const [duration, setDuration] = useState(8);
  const [path, setPath] = useState(adapter.paths[0]?.value ?? 'reference');
  const [music, setMusic] = useState<'bells' | 'musicbox' | 'none' | 'file'>('bells');
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [overlay, setOverlay] = useState<Overlay>({ greeting: 'Merry Christmas', font: 'Fredoka', color: '#fff6dd', position: 'bottom', transition: 'fade' });
  const [busy, setBusy] = useState<{ p: number; stage: string } | null>(null);
  const [caps, setCaps] = useState<Awaited<ReturnType<typeof videoCapabilities>> | null>(null);
  const [card, setCard] = useState({ title: 'Merry Christmas', message: '', signature: '' });
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    if (open && !caps) videoCapabilities().then(setCaps);
  }, [open]);
  const size = sizeFor(ratio, tier, custom, maxEdge);
  const tierAllowed = (x: ResTier) => (x === '4k' ? maxEdge >= 3840 : x === '2k' ? maxEdge >= 2560 : true);

  const run = async (fn: () => Promise<void>) => {
    try {
      setBusy({ p: 0, stage: '' });
      await fn();
      toast(t('download') + ' ✓', 'success');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast(t('failed') + ': ' + (e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const exportImage = () =>
    run(async () => {
      const c = await adapter.still({ width: size.w, height: size.h, transparent: transparent && format === 'png' });
      const blob = format === 'png' ? await canvasToBlob(c, 'image/png') : await canvasToBlob(flatten(c), 'image/jpeg', 0.93);
      downloadBlob(blob, `${defaultTitle}-${size.w}x${size.h}.${format}`);
    });

  const exportVideo = () =>
    run(async () => {
      const vs = vFormat === 'gif' ? sizeFor(ratio, '1080', custom, 1080) : sizeFor(ratio, tier, custom, Math.min(maxEdge, 3840));
      abort.current = new AbortController();
      await adapter.beginVideo({ width: vs.w, height: vs.h });
      try {
        const blob = await renderVideo({
          width: vs.w,
          height: vs.h,
          fps: 30,
          duration,
          format: vFormat,
          overlay,
          music: music === 'file' ? (musicFile ?? 'none') : music,
          frame: (tt, time) => adapter.frame({ path, t: tt, time }),
          onProgress: (p, stage) => setBusy({ p, stage }),
          signal: abort.current.signal,
        });
        downloadBlob(blob, `${defaultTitle}-${vs.w}x${vs.h}.${blob.type.includes('mp4') ? 'mp4' : blob.type.includes('gif') ? 'gif' : 'webm'}`);
      } finally {
        adapter.endVideo();
      }
    });

  const exportCard = () =>
    run(async () => {
      const W = 1500,
        H = 2100;
      const shot = await adapter.still({ width: 1300, height: 1300, transparent: false });
      const c = makeCanvas(W, H);
      const g = c.getContext('2d')!;
      g.fillStyle = '#fbf4e4';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = '#b3202a';
      g.lineWidth = 18;
      g.strokeRect(40, 40, W - 80, H - 80);
      g.strokeStyle = '#d9a441';
      g.lineWidth = 4;
      g.strokeRect(70, 70, W - 140, H - 140);
      g.save();
      g.beginPath();
      g.roundRect(100, 100, 1300, 1300, 28);
      g.clip();
      g.drawImage(shot, 100, 100);
      g.restore();
      g.fillStyle = '#2a1c14';
      g.textAlign = 'center';
      g.font = '600 110px "Fredoka", "Huninn", sans-serif';
      g.fillText(card.title, W / 2, 1560);
      g.font = '52px "Nunito", "Huninn", sans-serif';
      card.message.split('\n').slice(0, 5).forEach((l, i) => g.fillText(l, W / 2, 1660 + i * 70));
      g.font = '500 48px "Fredoka", "Huninn", sans-serif';
      g.fillStyle = '#b3202a';
      g.fillText(card.signature ? '— ' + card.signature : '', W / 2, H - 130);
      downloadBlob(await canvasToBlob(c, 'image/png'), `${defaultTitle}-card.png`);
    });

  const ratios: { value: Ratio; label: string }[] = [
    { value: '1:1', label: '1:1' },
    { value: '4:5', label: '4:5' },
    { value: '9:16', label: '9:16' },
    { value: '16:9', label: '16:9' },
    { value: 'custom', label: t('custom') },
  ];
  return (
    <Modal open={open} onClose={() => (busy ? abort.current?.abort() : onClose())} title={t('exportTitle')} wide>
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {(['image', 'video', 'ecard', 'json'] as Tab[]).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} aria-pressed={tab === k} className="btn" onClick={() => setTab(k)} data-testid={`export-tab-${k}`}>
            {t(k === 'image' ? 'image' : k === 'video' ? 'video' : k === 'ecard' ? 'ecard' : 'backup')}
          </button>
        ))}
      </div>
      {(tab === 'image' || tab === 'video') && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <Segmented label={t('ratio')} value={ratio} options={ratios} onChange={setRatio} />
          {!(tab === 'video' && vFormat === 'gif') && (
            <div>
              <span className="label">
                {t('resolution')} <span className="normal-case tracking-normal opacity-70">({t('deviceLimited')}: {maxEdge}px)</span>
              </span>
              <div className="flex gap-1.5">
                {(['1080', '2k', '4k'] as ResTier[]).map((x) => (
                  <button key={x} className="chip" aria-pressed={tier === x} disabled={!tierAllowed(x)} onClick={() => setTier(x)}>
                    {x === '1080' ? '1080p' : x.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          )}
          {ratio === 'custom' && (
            <div className="flex gap-2 sm:col-span-2">
              <label className="flex-1">
                <span className="label">{t('width')}</span>
                <input type="number" className="field" min={64} max={maxEdge} value={custom.w} onChange={(e) => setCustom({ ...custom, w: Number(e.target.value) })} />
              </label>
              <label className="flex-1">
                <span className="label">{t('height')}</span>
                <input type="number" className="field" min={64} max={maxEdge} value={custom.h} onChange={(e) => setCustom({ ...custom, h: Number(e.target.value) })} />
              </label>
            </div>
          )}
          <p className="text-xs font-bold text-ink-soft sm:col-span-2" data-testid="export-size">
            {tab === 'video' && vFormat === 'gif' ? sizeFor(ratio, '1080', custom, 640).w : size.w} × {tab === 'video' && vFormat === 'gif' ? sizeFor(ratio, '1080', custom, 640).h : size.h}px
          </p>
        </div>
      )}
      {tab === 'image' && (
        <div className="space-y-3">
          <Segmented label={t('format')} value={format} options={[{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }]} onChange={setFormat} />
          {format === 'png' && (
            <label className="flex items-center gap-2 text-sm font-bold">
              <input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} data-testid="export-transparent" /> {t('transparentBg')}
            </label>
          )}
          <button className="btn btn-primary" onClick={exportImage} disabled={!!busy} data-testid="export-image">
            <Icon name="download" /> {t('startExport')}
          </button>
        </div>
      )}
      {tab === 'video' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Segmented
            label={t('format')}
            value={vFormat}
            options={[
              { value: 'mp4', label: `MP4${caps && !caps.mp4 && !caps.serverMp4 ? ' ✕' : ''}` },
              { value: 'webm', label: 'WebM' },
              { value: 'gif', label: 'GIF' },
            ]}
            onChange={setVFormat}
          />
          <Slider label={t('duration')} value={duration} min={3} max={30} step={1} onChange={setDuration} format={(v) => `${v}s`} />
          <div className="sm:col-span-2">
            <Segmented label={t('cameraPath')} value={path} options={adapter.paths} onChange={setPath} />
          </div>
          <div>
            <Segmented
              label={t('music')}
              value={music}
              options={[
                { value: 'bells', label: opt('bells') },
                { value: 'musicbox', label: opt('musicbox') },
                { value: 'file', label: t('upload') },
                { value: 'none', label: t('none') },
              ]}
              onChange={setMusic}
            />
            {music === 'file' && <input type="file" accept="audio/*" className="mt-2 text-xs" onChange={(e) => setMusicFile(e.target.files?.[0] ?? null)} />}
          </div>
          <Segmented
            label={t('transition')}
            value={overlay.transition}
            options={[
              { value: 'fade', label: opt('fade') },
              { value: 'iris', label: opt('iris') },
              { value: 'slide', label: opt('slide') },
              { value: 'none', label: t('none') },
            ]}
            onChange={(v) => setOverlay({ ...overlay, transition: v })}
          />
          <label className="sm:col-span-2">
            <span className="label">{t('greeting')}</span>
            <textarea className="field" rows={2} value={overlay.greeting} onChange={(e) => setOverlay({ ...overlay, greeting: e.target.value })} />
          </label>
          <Segmented label="" value={overlay.position} options={[{ value: 'top', label: '↑' }, { value: 'center', label: '•' }, { value: 'bottom', label: '↓' }]} onChange={(v) => setOverlay({ ...overlay, position: v })} />
          <div className="flex items-end gap-2">
            <select className="field" value={overlay.font} onChange={(e) => setOverlay({ ...overlay, font: e.target.value })} aria-label={t('font')}>
              {['Fredoka', 'Nunito', 'Gaegu', 'Caveat', 'Huninn', 'Zen Maru Gothic'].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <input type="color" aria-label={t('color')} value={overlay.color} onChange={(e) => setOverlay({ ...overlay, color: e.target.value })} className="h-9 w-12 rounded border-2 border-ink" />
          </div>
          {caps && (
            <p className="text-xs text-ink-soft sm:col-span-2" data-testid="video-caps">
              WebCodecs: {caps.webcodecs ? '✓' : '✕'} · MP4 (H.264): {caps.mp4 ? '✓' : caps.serverMp4 ? 'server FFmpeg' : '✕'} · WebM: {caps.webm || caps.mediaRecorderWebm ? '✓' : '✕'}
            </p>
          )}
          <div className="sm:col-span-2">
            <button className="btn btn-primary" onClick={exportVideo} disabled={!!busy || (vFormat === 'mp4' && !!caps && !caps.mp4 && !caps.serverMp4)} data-testid="export-video">
              <Icon name="video" /> {t('startExport')}
            </button>
          </div>
        </div>
      )}
      {tab === 'ecard' && (
        <div className="space-y-3">
          <label className="block">
            <span className="label">{t('title')}</span>
            <input className="field" value={card.title} onChange={(e) => setCard({ ...card, title: e.target.value })} />
          </label>
          <label className="block">
            <span className="label">{t('message')}</span>
            <textarea className="field" rows={3} value={card.message} onChange={(e) => setCard({ ...card, message: e.target.value })} />
          </label>
          <label className="block">
            <span className="label">{t('signature')}</span>
            <input className="field" value={card.signature} onChange={(e) => setCard({ ...card, signature: e.target.value })} />
          </label>
          <button className="btn btn-primary" onClick={exportCard} disabled={!!busy} data-testid="export-card">
            <Icon name="download" /> {t('startExport')}
          </button>
        </div>
      )}
      {tab === 'json' && (
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-gold" disabled={!work} onClick={() => work && exportJson(work)} data-testid="export-json">
            <Icon name="download" /> {t('exportJson')}
          </button>
          <label className="btn">
            <Icon name="upload" /> {t('importJson')}
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              data-testid="import-json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const w = await importJson(f);
                  onImported?.(w);
                } catch (err) {
                  toast((err as Error).message, 'error');
                }
              }}
            />
          </label>
        </div>
      )}
      {busy && (
        <div className="mt-4" role="progressbar" aria-valuenow={Math.round(busy.p * 100)} data-testid="export-progress">
          <div className="mb-1 text-xs font-bold">
            {t('exporting')} {busy.stage} {Math.round(busy.p * 100)}%
          </div>
          <div className="h-3 overflow-hidden rounded-full border-2 border-ink bg-cream">
            <div className="h-full bg-cranberry transition-all" style={{ width: `${busy.p * 100}%` }} />
          </div>
        </div>
      )}
    </Modal>
  );
}
