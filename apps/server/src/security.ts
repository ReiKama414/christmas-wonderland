import type { FastifyInstance } from 'fastify';
import type { Config } from './config';

/**
 * Fastify `trustProxy` from the TRUST_PROXY env value.
 * `true` trusts every X-Forwarded-For hop, which lets anyone spoof their IP (and so the IP quota and
 * ADMIN_IPS). We therefore map "true" to a single hop: only the address added by the one reverse
 * proxy in front of us is believed. Numbers mean that many hops; anything else is a list of
 * proxy IPs/CIDRs.
 */
export type TrustProxy = boolean | string[] | ((addr: string, hop: number) => boolean);

export function parseTrustProxy(v: string | undefined): TrustProxy {
  const s = (v ?? '').trim();
  if (!s || s === 'false' || s === '0') return false;
  // same semantics as proxy-addr's numeric trust: believe the first `hops` addresses from the socket
  const hops = s === 'true' ? 1 : /^\d+$/.test(s) ? Number(s) : 0;
  if (hops) return (_addr, i) => i < hops;
  return s.split(',').map((x) => x.trim()).filter(Boolean);
}

/** Content-Security-Policy for the SPA shell. Everything is first-party: no CDN, no analytics. */
export function cspFor(host: string | undefined) {
  const ws = host && /^[\w.\-:[\]]+$/.test(host) ? ` ws://${host} wss://${host}` : '';
  return [
    "default-src 'self'",
    "script-src 'self'",
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' data: blob:${ws}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function registerSecurityHeaders(app: FastifyInstance, cfg: Config) {
  const https = cfg.publicBaseUrl.startsWith('https://');
  app.addHook('onSend', async (req, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    // share links carry the work id; never leak them to other sites
    reply.header('Referrer-Policy', 'same-origin');
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), fullscreen=(self)');
    reply.header('Cross-Origin-Opener-Policy', 'same-origin');
    if (https) reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    const type = String(reply.getHeader('content-type') ?? '');
    if (type.startsWith('text/html')) {
      reply.header('Content-Security-Policy', cspFor(req.headers.host));
      reply.header('X-Frame-Options', 'DENY');
    }
    return payload;
  });
}

/** Strings that may appear in a stored document: no remote URLs (tracking pixels / IP leaks) or script URLs. */
const BAD_URL = /^\s*(?:javascript:|vbscript:|file:|ftp:|https?:|\/\/|data:(?!image\/(?:png|jpe?g|webp|gif|svg\+xml)[;,]))/i;

/** Keys that hold image references in documents (OrnamentDesign.image, Element2D.src, ...). */
const URL_KEY = /^(?:image|src|href|url|photo|texture|background(?:Image)?|\w*(?:Url|Image|Src))$/;

/** Returns the JSON path of the first unsafe image reference in `v`, or null. Free text is not checked. */
export function findUnsafeUrl(v: unknown, path = '$', depth = 0, key = ''): string | null {
  if (depth > 40) return path;
  if (typeof v === 'string') return URL_KEY.test(key) && BAD_URL.test(v) ? path : null;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const r = findUnsafeUrl(v[i], `${path}[${i}]`, depth + 1, key);
      if (r) return r;
    }
    return null;
  }
  if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      const r = findUnsafeUrl(x, `${path}.${k}`, depth + 1, k);
      if (r) return r;
    }
  }
  return null;
}

/** Tiny fixed-window limiter for WebSocket traffic (HTTP uses @fastify/rate-limit). */
export function windowLimiter(max: number, windowMs: number) {
  let start = Date.now();
  let n = 0;
  return () => {
    const now = Date.now();
    if (now - start > windowMs) {
      start = now;
      n = 0;
    }
    return ++n <= max;
  };
}
