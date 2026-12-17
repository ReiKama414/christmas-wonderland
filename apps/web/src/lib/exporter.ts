// Real export pipeline: still images, GIF (gifenc), MP4/WebM (WebCodecs via mediabunny),
// with MediaRecorder + server FFmpeg fallbacks. Music is synthesized locally (original melody).
import { fontName } from './fonts';
import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { api } from './api';
import { makeCanvas } from './compose';

export type Ratio = '1:1' | '4:5' | '9:16' | '16:9' | 'custom';
export type ResTier = '1080' | '2k' | '4k';

export function sizeFor(ratio: Ratio, tier: ResTier, custom?: { w: number; h: number }, maxEdge = 3840) {
  if (ratio === 'custom' && custom) {
    const k = Math.min(1, maxEdge / Math.max(custom.w, custom.h));
    return { w: Math.round(custom.w * k), h: Math.round(custom.h * k) };
  }
  const short = tier === '4k' ? 2160 : tier === '2k' ? 1440 : 1080;
  const [a, b] = (ratio === 'custom' ? '16:9' : ratio).split(':').map(Number);
  let w: number, h: number;
  if (a >= b) {
    h = short;
    w = Math.round((short * a) / b);
  } else {
    w = short;
    h = Math.round((short * b) / a);
  }
  const k = Math.min(1, maxEdge / Math.max(w, h));
  // even dimensions for video encoders
  return { w: Math.round((w * k) / 2) * 2, h: Math.round((h * k) / 2) * 2 };
}

export function canvasToBlob(c: HTMLCanvasElement, type: 'image/png' | 'image/jpeg', q = 0.92): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), type, q));
}

/** Flatten onto a background colour (JPG has no alpha). */
export function flatten(c: HTMLCanvasElement, bg = '#ffffff') {
  const o = makeCanvas(c.width, c.height);
  const g = o.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, o.width, o.height);
  g.drawImage(c, 0, 0);
  return o;
}

// ------------------------------------------------------------------ music (original, synthesized)
const MELODIES: Record<string, number[][]> = {
  // [midi note, beats]; an original lilting waltz in G major
  bells: [
    [67, 1], [71, 1], [74, 1], [76, 2], [74, 1], [71, 2], [69, 1], [67, 3],
    [64, 1], [67, 1], [71, 1], [72, 2], [71, 1], [69, 2], [67, 1], [66, 3],
    [67, 1], [71, 1], [74, 1], [79, 2], [78, 1], [76, 2], [74, 1], [71, 3],
    [72, 1], [71, 1], [69, 1], [67, 2], [66, 1], [67, 3], [0, 3],
  ],
  musicbox: [
    [79, 1], [76, 1], [72, 1], [76, 1], [79, 2], [81, 1], [79, 1], [76, 1], [74, 3],
    [77, 1], [74, 1], [71, 1], [74, 1], [77, 2], [79, 1], [77, 1], [74, 1], [72, 3],
  ],
};

export async function synthMusic(kind: 'bells' | 'musicbox', seconds: number, sampleRate = 48000): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const master = ctx.createGain();
  master.gain.value = 0.32;
  master.connect(ctx.destination);
  // soft room reverb via feedback delay
  const delay = ctx.createDelay();
  delay.delayTime.value = 0.23;
  const fb = ctx.createGain();
  fb.gain.value = 0.28;
  delay.connect(fb).connect(delay);
  delay.connect(master);
  const beat = kind === 'bells' ? 0.42 : 0.36;
  const mel = MELODIES[kind];
  const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
  let t = 0.05;
  const note = (m: number, when: number, dur: number, vel: number) => {
    // bell: inharmonic partials with fast decay
    const partials = kind === 'bells' ? [1, 2.0, 2.76, 4.07, 5.4] : [1, 2, 3, 4.2];
    partials.forEach((p, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = hz(m) * p;
      const g = ctx.createGain();
      const a = vel / (i + 1.4);
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(a, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * (kind === 'bells' ? 2.4 : 1.6) / (1 + i * 0.6));
      o.connect(g);
      g.connect(master);
      g.connect(delay);
      o.start(when);
      o.stop(when + dur * 3);
    });
  };
  while (t < seconds) {
    for (const [m, b] of mel) {
      if (t >= seconds) break;
      if (m) note(m, t, b * beat, 0.5);
      // gentle bass on downbeats
      if (m && b >= 2) note(m - 24, t, b * beat, 0.22);
      t += b * beat;
    }
  }
  // fade out
  master.gain.setValueAtTime(0.32, Math.max(0, seconds - 1.2));
  master.gain.linearRampToValueAtTime(0, seconds);
  return ctx.startRendering();
}

export async function decodeMusicFile(file: File, seconds: number, sampleRate = 48000): Promise<AudioBuffer> {
  const ac = new AudioContext({ sampleRate });
  const buf = await ac.decodeAudioData(await file.arrayBuffer());
  ac.close();
  // trim & fade to duration
  const off = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const src = off.createBufferSource();
  src.buffer = buf;
  const g = off.createGain();
  g.gain.setValueAtTime(1, Math.max(0, seconds - 1));
  g.gain.linearRampToValueAtTime(0, seconds);
  src.connect(g).connect(off.destination);
  src.start(0);
  return off.startRendering();
}

// ------------------------------------------------------------------ overlays
export interface Overlay {
  greeting: string;
  font: string;
  color: string;
  position: 'top' | 'center' | 'bottom';
  transition: 'fade' | 'iris' | 'slide' | 'none';
}

export function drawOverlay(g: CanvasRenderingContext2D, w: number, h: number, t: number, duration: number, o: Overlay) {
  const time = t * duration;
  // greeting text fades in after 0.6s with a soft drop shadow
  if (o.greeting) {
    const a = Math.min(1, Math.max(0, (time - 0.6) / 0.8)) * Math.min(1, Math.max(0, (duration - time - 0.3) / 0.6));
    if (a > 0) {
      const lines = o.greeting.split('\n').slice(0, 3);
      const fs = Math.round(Math.min(w, h) * 0.075);
      g.save();
      g.globalAlpha = a;
      g.font = `${fs}px "${fontName(o.font)}", "Huninn", "Zen Maru Gothic", sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,0.55)';
      g.shadowBlur = fs * 0.3;
      g.fillStyle = o.color;
      const y0 = o.position === 'top' ? h * 0.14 : o.position === 'center' ? h * 0.5 - ((lines.length - 1) * fs * 0.6) : h * 0.84 - (lines.length - 1) * fs * 1.2;
      lines.forEach((l, i) => g.fillText(l, w / 2, y0 + i * fs * 1.2, w * 0.9));
      g.restore();
    }
  }
  const edge = Math.min(1, time / 0.7, (duration - time) / 0.7);
  if (edge < 1 && o.transition !== 'none') {
    const k = Math.max(0, edge);
    g.save();
    if (o.transition === 'fade') {
      g.fillStyle = `rgba(10,6,4,${1 - k})`;
      g.fillRect(0, 0, w, h);
    } else if (o.transition === 'iris') {
      g.beginPath();
      g.rect(0, 0, w, h);
      g.arc(w / 2, h / 2, Math.hypot(w, h) * 0.5 * k, 0, Math.PI * 2, true);
      g.fillStyle = '#0a0604';
      g.fill();
    } else if (o.transition === 'slide') {
      g.fillStyle = '#0a0604';
      const cover = (1 - k) * w;
      g.fillRect(time < duration / 2 ? w - cover : 0, 0, cover, h);
    }
    g.restore();
  }
}

// ------------------------------------------------------------------ jobs
export interface VideoJob {
  width: number;
  height: number;
  fps: number;
  duration: number;
  format: 'mp4' | 'webm' | 'gif';
  frame: (t: number, timeSec: number) => CanvasImageSource | Promise<CanvasImageSource>;
  overlay: Overlay;
  music: 'bells' | 'musicbox' | 'none' | File;
  onProgress?: (p: number, stage: string) => void;
  signal?: AbortSignal;
}

export async function videoCapabilities() {
  const out = { webcodecs: typeof VideoEncoder !== 'undefined', mp4: false, webm: false, mediaRecorderWebm: false, serverMp4: false };
  try {
    const mb = await import('mediabunny');
    out.mp4 = out.webcodecs && (await mb.canEncodeVideo('avc', { width: 1280, height: 720 }));
    out.webm = out.webcodecs && ((await mb.canEncodeVideo('vp9', { width: 1280, height: 720 })) || (await mb.canEncodeVideo('vp8', { width: 1280, height: 720 })));
  } catch {
    /* no webcodecs */
  }
  out.mediaRecorderWebm = typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.('video/webm');
  try {
    out.serverMp4 = (await api.transcodeAvailable()).available;
  } catch {
    out.serverMp4 = false;
  }
  return out;
}

async function composeFrame(job: VideoJob, comp: HTMLCanvasElement, i: number, frames: number) {
  const t = frames <= 1 ? 0 : i / (frames - 1);
  const src = await job.frame(t, i / job.fps);
  const g = comp.getContext('2d')!;
  g.clearRect(0, 0, comp.width, comp.height);
  g.drawImage(src, 0, 0, comp.width, comp.height);
  drawOverlay(g, comp.width, comp.height, t, job.duration, job.overlay);
}

export async function renderGif(job: VideoJob): Promise<Blob> {
  const k = Math.min(1, 640 / Math.max(job.width, job.height));
  const comp = makeCanvas(job.width * k, job.height * k);
  const fps = Math.min(job.fps, 15);
  const frames = Math.round(job.duration * fps);
  const gif = GIFEncoder();
  for (let i = 0; i < frames; i++) {
    if (job.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    await composeFrame({ ...job, fps }, comp, i, frames);
    const { data } = comp.getContext('2d')!.getImageData(0, 0, comp.width, comp.height);
    const palette = quantize(data, 256, { format: 'rgb565' });
    gif.writeFrame(applyPalette(data, palette, 'rgb565'), comp.width, comp.height, { palette, delay: Math.round(1000 / fps) });
    job.onProgress?.((i + 1) / frames, 'gif');
    if (i % 4 === 0) await new Promise((r) => setTimeout(r));
  }
  gif.finish();
  return new Blob([gif.bytes() as BlobPart], { type: 'image/gif' });
}

async function musicBuffer(job: VideoJob): Promise<AudioBuffer | null> {
  if (job.music === 'none') return null;
  if (job.music instanceof File) return decodeMusicFile(job.music, job.duration);
  return synthMusic(job.music, job.duration);
}

/** Frame-exact encoding with WebCodecs. */
export async function renderVideoWebCodecs(job: VideoJob): Promise<Blob> {
  const mb = await import('mediabunny');
  const isMp4 = job.format === 'mp4';
  const comp = makeCanvas(job.width, job.height);
  let vcodec: 'avc' | 'vp9' | 'vp8' = isMp4 ? 'avc' : 'vp9';
  if (!isMp4 && !(await mb.canEncodeVideo('vp9', { width: job.width, height: job.height }))) vcodec = 'vp8';
  if (!(await mb.canEncodeVideo(vcodec, { width: job.width, height: job.height }))) throw new Error('VIDEO_CODEC_UNSUPPORTED');
  const output = new mb.Output({ format: isMp4 ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat(), target: new mb.BufferTarget() });
  const video = new mb.CanvasSource(comp, { codec: vcodec, bitrate: mb.QUALITY_HIGH, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: job.fps });
  const audioBuf = await musicBuffer(job).catch(() => null);
  let audio: InstanceType<typeof mb.AudioBufferSource> | null = null;
  if (audioBuf) {
    const acodec = isMp4 ? 'aac' : 'opus';
    if (await mb.canEncodeAudio(acodec)) {
      audio = new mb.AudioBufferSource({ codec: acodec, bitrate: mb.QUALITY_MEDIUM });
      output.addAudioTrack(audio);
    }
  }
  await output.start();
  const frames = Math.round(job.duration * job.fps);
  for (let i = 0; i < frames; i++) {
    if (job.signal?.aborted) {
      await output.cancel();
      throw new DOMException('aborted', 'AbortError');
    }
    await composeFrame(job, comp, i, frames);
    await video.add(i / job.fps, 1 / job.fps);
    job.onProgress?.((i + 1) / frames, 'encode');
  }
  video.close();
  if (audio && audioBuf) {
    await audio.add(audioBuf);
    audio.close();
  }
  await output.finalize();
  return new Blob([(output.target as InstanceType<typeof mb.BufferTarget>).buffer!], { type: isMp4 ? 'video/mp4' : 'video/webm' });
}

/** Real-time fallback for browsers without WebCodecs. */
export async function renderVideoMediaRecorder(job: VideoJob): Promise<Blob> {
  const comp = makeCanvas(job.width, job.height);
  const stream = comp.captureStream(job.fps);
  const audioBuf = await musicBuffer(job).catch(() => null);
  let ac: AudioContext | null = null;
  if (audioBuf) {
    ac = new AudioContext();
    const dest = ac.createMediaStreamDestination();
    const src = ac.createBufferSource();
    src.buffer = audioBuf;
    src.connect(dest);
    src.start();
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  }
  const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm', videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  rec.start(250);
  const frames = Math.round(job.duration * job.fps);
  const start = performance.now();
  for (let i = 0; i < frames; i++) {
    await composeFrame(job, comp, i, frames);
    job.onProgress?.((i + 1) / frames, 'record');
    const due = start + ((i + 1) * 1000) / job.fps;
    await new Promise((r) => setTimeout(r, Math.max(0, due - performance.now())));
  }
  rec.stop();
  await done;
  ac?.close();
  return new Blob(chunks, { type: 'video/webm' });
}

export async function renderVideo(job: VideoJob): Promise<Blob> {
  if (job.format === 'gif') return renderGif(job);
  if (typeof VideoEncoder !== 'undefined') {
    try {
      return await renderVideoWebCodecs(job);
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      if (job.format === 'webm') return renderVideoMediaRecorder(job);
      // MP4 without local H.264: record WebM then transcode on the server with FFmpeg
      const webm = await renderVideoMediaRecorder({ ...job, format: 'webm' });
      job.onProgress?.(1, 'transcode');
      return api.transcode(webm);
    }
  }
  const webm = await renderVideoMediaRecorder({ ...job, format: 'webm' });
  if (job.format === 'webm') return webm;
  job.onProgress?.(1, 'transcode');
  return api.transcode(webm);
}
