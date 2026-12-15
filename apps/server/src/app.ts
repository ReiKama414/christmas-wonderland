import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Config } from './config';
import { migrate, type Db } from './db';
import { createRealtime, type Realtime } from './realtime';
import { registerMiscRoutes } from './routes/misc';
import { registerWorkRoutes } from './routes/works';
import type { Storage } from './storage';
import { isAdmin } from './auth';
import { registerSecurityHeaders } from './security';

export interface Ctx {
  cfg: Config;
  db: Db;
  storage: Storage;
  realtime: Realtime;
  now: () => Date;
  mutex<T>(key: string, fn: () => Promise<T>): Promise<T>;
}

export async function buildApp(opts: { cfg: Config; db: Db; storage: Storage; now?: () => Date; logger?: boolean }): Promise<{ app: FastifyInstance; ctx: Ctx }> {
  const app = Fastify({
    logger: opts.logger ? { serializers: { req: (r) => ({ method: r.method, url: String(r.url).split('?')[0] }) } } : false,
    trustProxy: opts.cfg.trustProxy,
    bodyLimit: 5 * 1024 * 1024,
  });
  await migrate(opts.db, (m) => app.log.info(m));
  registerSecurityHeaders(app, opts.cfg);
  // same-origin by default; extra origins (e.g. a separate front-end host) must be listed in CORS_ORIGINS
  await app.register(cors, { origin: opts.cfg.corsOrigins.length ? opts.cfg.corsOrigins : false, credentials: false });
  await app.register(multipart, { limits: { files: 1, fields: 10, fieldSize: 1024, parts: 12 } });
  await app.register(websocket, { options: { maxPayload: 1024 * 1024 } });
  await app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
    // the operator (ADMIN_TOKEN / ADMIN_IPS) is exempt, like the IP quota
    allowList: (req) => req.url.startsWith('/uploads/') || req.url.startsWith('/assets/') || isAdmin(req, opts.cfg),
    errorResponseBuilder: (_req, c) => ({ statusCode: 429, error: 'RATE_LIMITED', message: `Too many requests, retry in ${Math.ceil(c.ttl / 1000)}s` }),
  });

  const locks = new Map<string, Promise<unknown>>();
  const ctx: Ctx = {
    cfg: opts.cfg,
    db: opts.db,
    storage: opts.storage,
    realtime: null as unknown as Realtime,
    now: opts.now ?? (() => new Date()),
    mutex(key, fn) {
      const prev = locks.get(key) ?? Promise.resolve();
      const next = prev.then(fn, fn);
      locks.set(key, next.catch(() => {}));
      return next;
    },
  };
  ctx.realtime = createRealtime(app, ctx);

  // privacy retention: uploader IPs only serve the 24 h upload cap, so drop them after 30 days
  const purgeIps = () => opts.db.query("UPDATE uploads SET uploader_ip = NULL WHERE uploader_ip IS NOT NULL AND created_at < now() - interval '30 days'").catch((e) => app.log.warn(e));
  void purgeIps();
  const purgeTimer = setInterval(purgeIps, 6 * 3600 * 1000);
  purgeTimer.unref();
  app.addHook('onClose', async () => clearInterval(purgeTimer));
  registerWorkRoutes(app, ctx);
  registerMiscRoutes(app, ctx);

  // Serve the built SPA in production
  if (existsSync(join(opts.cfg.webDist, 'index.html'))) {
    const fstatic = (await import('@fastify/static')).default;
    await app.register(fstatic, {
      root: opts.cfg.webDist,
      wildcard: true,
      setHeaders(res, path) {
        // hashed bundles never change; the HTML shell must always be revalidated
        res.header('cache-control', /[\\/]assets[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api/') && !req.url.startsWith('/uploads/') && !req.url.startsWith('/assets/')) return reply.header('cache-control', 'no-cache').sendFile('index.html');
      return reply.code(404).send({ error: 'NOT_FOUND' });
    });
  }
  return { app, ctx };
}
