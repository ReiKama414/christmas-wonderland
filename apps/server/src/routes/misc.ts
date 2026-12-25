import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { adventDoorOpen, uid } from '@cw/shared';
import { clientIp, isAdmin } from '../auth';
import type { Ctx } from '../app';
import { loadWork, toMeta } from './works';

const IMAGE_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

// Advent door content is server-gated exactly like secret wishes: unopened doors carry no content.
const ADVENT: { asset: string; en: string; zh: string; ja: string }[] = Array.from({ length: 24 }, (_, i) => {
  const pool = [
    ['bauble-red-glitter', 'Hang one ornament for someone you miss.', '替想念的人掛一顆吊飾', '会いたい人のためにオーナメントをひとつ'],
    ['cocoa-0', 'Make a warm drink and send a photo to a friend.', '泡一杯熱飲，拍照傳給朋友', 'あたたかい飲み物を作って友だちに写真を'],
    ['snowflake-3', 'Cut a paper snowflake — no two are alike.', '剪一片紙雪花', '紙で雪の結晶を切ってみよう'],
    ['text-joy', 'Write down three small joys from this year.', '寫下今年三件小小的快樂', '今年の小さな幸せを3つ書こう'],
    ['gingerbread-happy', 'Bake (or buy) a cookie and share half.', '烤（或買）一塊餅乾，分一半出去', 'クッキーを半分こしよう'],
    ['star-gold-burst', 'Look for the brightest star tonight.', '今晚找找最亮的那顆星', '今夜いちばん明るい星を探そう'],
    ['envelope-0', 'Send a wish to a friend’s tree.', '到朋友的樹上留一則祝福', '友だちのツリーに願いを'],
    ['cat-ginger-happy-hat', 'Give a pet (or a plush) a holiday hug.', '給寵物或玩偶一個聖誕擁抱', 'ペットやぬいぐるみをぎゅっと'],
  ];
  const p = pool[i % pool.length];
  return { asset: p[0], en: p[1], zh: p[2], ja: p[3] };
});

const limit = (max: number) => ({ config: { rateLimit: { max, timeWindow: '1 minute' } } });
const UPLOADS_PER_IP_PER_DAY = 30;
const TRANSCODE_TIMEOUT_MS = 120_000;
const TRANSCODE_DISABLED = process.env.DISABLE_TRANSCODE === 'true';
let transcoding = 0;

export function registerMiscRoutes(app: FastifyInstance, ctx: Ctx) {
  app.post('/api/uploads', limit(30), async (req, reply) => {
    if (!isAdmin(req, ctx.cfg)) {
      const { rows } = await ctx.db.query<{ n: string }>("SELECT count(*)::text AS n FROM uploads WHERE uploader_ip = $1 AND created_at > now() - interval '1 day'", [clientIp(req)]);
      if (Number(rows[0].n) >= UPLOADS_PER_IP_PER_DAY) return reply.code(429).send({ error: 'UPLOAD_QUOTA', message: 'Daily upload limit reached.' });
    }
    const file = await req.file({ limits: { fileSize: ctx.cfg.uploadLimitMb * 1024 * 1024 } });
    if (!file) return reply.code(400).send({ error: 'NO_FILE' });
    const ext = IMAGE_MIME[file.mimetype];
    if (!ext) return reply.code(415).send({ error: 'UNSUPPORTED_TYPE' });
    const buf = await file.toBuffer();
    if (file.file.truncated) return reply.code(413).send({ error: 'TOO_LARGE' });
    // sniff magic bytes so a renamed file cannot masquerade as an image
    const sig = buf.subarray(0, 12).toString('hex');
    const ok =
      (ext === 'png' && sig.startsWith('89504e47')) ||
      (ext === 'jpg' && sig.startsWith('ffd8ff')) ||
      (ext === 'gif' && sig.startsWith('47494638')) ||
      (ext === 'webp' && sig.startsWith('52494646') && buf.subarray(8, 12).toString() === 'WEBP') ||
      (ext === 'svg' && /<svg[\s>]/i.test(buf.subarray(0, 2048).toString()));
    if (!ok) return reply.code(415).send({ error: 'SIGNATURE_MISMATCH' });
    const id = uid('u_');
    const key = `img/${id}.${ext}`;
    await ctx.storage.put(key, buf, file.mimetype);
    await ctx.db.query('INSERT INTO uploads (id, key, mime, size, uploader_ip) VALUES ($1,$2,$3,$4,$5)', [id, key, file.mimetype, buf.length, clientIp(req)]);
    return reply.code(201).send({ id, url: `/uploads/${key}` });
  });

  app.get('/uploads/*', async (req, reply) => {
    const key = (req.params as { '*': string })['*'];
    const obj = await ctx.storage.get(key);
    if (!obj) return reply.code(404).send({ error: 'NOT_FOUND' });
    const ext = key.split('.').pop() ?? '';
    const mime = obj.mime ?? Object.entries(IMAGE_MIME).find(([, e]) => e === ext)?.[0] ?? (ext === 'mp4' ? 'video/mp4' : 'application/octet-stream');
    reply.header('Content-Type', mime);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    reply.header('Cache-Control', 'public, max-age=31536000, immutable');
    reply.header('Cross-Origin-Resource-Policy', 'cross-origin');
    return reply.send(obj.stream);
  });

  app.get('/api/site', async () => ({ contact: ctx.cfg.siteContact || null }));

  app.get('/api/advent', async (req) => {
    const q = req.query as { tz?: string };
    const tz = Math.max(-720, Math.min(840, Number(q.tz ?? 480) || 0));
    const now = ctx.now();
    return {
      now: now.toISOString(),
      doors: ADVENT.map((c, i) => {
        const day = i + 1;
        const open = adventDoorOpen(day, now, tz);
        return open ? { day, open, ...c } : { day, open };
      }),
    };
  });

  // Server-side MP4 transcoding (WebM -> H.264 MP4) for browsers without WebCodecs H.264.
  app.post('/api/transcode', { bodyLimit: 220 * 1024 * 1024, ...limit(3) }, async (req, reply) => {
    if (TRANSCODE_DISABLED) return reply.code(501).send({ error: 'TRANSCODE_DISABLED', message: 'Server transcoding is disabled.' });
    // CPU-heavy: one job at a time per server
    if (transcoding >= 1) return reply.code(503).send({ error: 'BUSY', message: 'Another video is being converted, try again shortly.' });
    transcoding++;
    try {
      return await transcode(req, reply);
    } finally {
      transcoding--;
    }
  });

  async function transcode(req: FastifyRequest, reply: FastifyReply) {
    const file = await req.file({ limits: { fileSize: 200 * 1024 * 1024 } });
    if (!file || !/^video\/webm/.test(file.mimetype)) return reply.code(415).send({ error: 'EXPECTED_WEBM' });
    const buf = await file.toBuffer();
    if (file.file.truncated) return reply.code(413).send({ error: 'TOO_LARGE' });
    // EBML magic: the input must really be Matroska/WebM, never a playlist or another container
    if (buf.subarray(0, 4).toString('hex') !== '1a45dfa3') return reply.code(415).send({ error: 'EXPECTED_WEBM' });
    const dir = mkdtempSync(join(tmpdir(), 'cw-'));
    const inp = join(dir, 'in.webm');
    const out = join(dir, 'out.mp4');
    writeFileSync(inp, buf);
    const code = await new Promise<number>((resolve) => {
      // -f matroska + file-only protocols: ffmpeg cannot be tricked into fetching URLs or other files
      const p = spawn(ctx.cfg.ffmpegPath, ['-nostdin', '-y', '-protocol_whitelist', 'file', '-f', 'matroska', '-i', inp, '-t', '120', '-map', '0:v:0', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '160k', out], { stdio: 'ignore' });
      const timer = setTimeout(() => p.kill('SIGKILL'), TRANSCODE_TIMEOUT_MS);
      p.on('error', () => (clearTimeout(timer), resolve(-1)));
      p.on('close', (c) => (clearTimeout(timer), resolve(c ?? -1)));
    });
    if (code !== 0 || !existsSync(out)) {
      rmSync(dir, { recursive: true, force: true });
      return reply.code(501).send({ error: 'FFMPEG_UNAVAILABLE' });
    }
    const data = readFileSync(out);
    rmSync(dir, { recursive: true, force: true });
    reply.header('Content-Type', 'video/mp4');
    return reply.send(data);
  }

  app.get('/api/transcode/available', async () => {
    if (TRANSCODE_DISABLED) return { available: false };
    const ok = await new Promise<boolean>((resolve) => {
      const p = spawn(ctx.cfg.ffmpegPath, ['-version'], { stdio: 'ignore' });
      p.on('error', () => resolve(false));
      p.on('close', (c) => resolve(c === 0));
    });
    return { available: ok };
  });

  // Social preview: inject Open Graph tags into the SPA shell for /w/:id and /t/:id (wish trees)
  const sharePage = async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const indexPath = join(ctx.cfg.webDist, 'index.html');
    if (!existsSync(indexPath)) return reply.code(404).send('Web build not found. Run pnpm build.');
    let html = readFileSync(indexPath, 'utf8');
    try {
      const row = await loadWork(ctx, id);
      if (row.visibility !== 'private') {
        const m = toMeta(row);
        const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
        const title = esc(m.title || 'Christmas Wonderland');
        const img = m.thumbnailUrl ? ctx.cfg.publicBaseUrl + m.thumbnailUrl : ctx.cfg.publicBaseUrl + '/og-default.png';
        const path = row.doc?.letters ? 't' : 'w';
        const tags = `<meta property="og:title" content="${title}"/><meta property="og:description" content="${esc((m.ownerName ? m.ownerName + ' · ' : '') + 'Hang an ornament and leave a wish')}"/><meta property="og:image" content="${esc(img)}"/><meta property="og:url" content="${esc(`${ctx.cfg.publicBaseUrl}/${path}/${encodeURIComponent(id)}`)}"/><meta name="twitter:card" content="summary_large_image"/>`;
        html = html.replace('</head>', tags + '</head>');
      }
    } catch {
      /* unknown id: SPA shows not-found */
    }
    reply.header('cache-control', 'no-cache');
    return reply.type('text/html').send(html);
  };
  app.get('/w/:id', sharePage);
  app.get('/t/:id', sharePage);
}
