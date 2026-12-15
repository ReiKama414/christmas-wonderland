import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { resolveRole, type Role } from '@cw/shared';
import type { Config } from './config';

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const newSecret = () => randomBytes(24).toString('base64url');

export function safeEq(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const header = (req: FastifyRequest, name: string) => {
  const v = req.headers[name];
  return (Array.isArray(v) ? v[0] : v) ?? '';
};

export function clientIp(req: FastifyRequest): string {
  return (req.ip || '').replace(/^::ffff:/, '');
}

/** The platform owner (the site operator) bypasses IP quotas via ADMIN_TOKEN or ADMIN_IPS. */
export function isAdmin(req: FastifyRequest, cfg: Config): boolean {
  const tok = header(req, 'x-admin-token');
  if (cfg.adminToken && tok && safeEq(sha256(tok), sha256(cfg.adminToken))) return true;
  const ip = clientIp(req);
  return cfg.adminIps.includes(ip);
}

export interface WorkAuthRow {
  owner_token_hash: string;
  edit_key_hash: string | null;
  allow_decorate: boolean;
}

export function roleFor(row: WorkAuthRow, tokens: { workToken?: string; editKey?: string }): Role {
  const isOwner = !!tokens.workToken && safeEq(sha256(tokens.workToken), row.owner_token_hash);
  const hasEditKey = !!tokens.editKey && !!row.edit_key_hash && safeEq(sha256(tokens.editKey), row.edit_key_hash);
  return resolveRole({ isOwner, hasEditKey, allowDecorate: row.allow_decorate });
}

export function requestTokens(req: FastifyRequest) {
  return {
    workToken: header(req, 'x-work-token') || undefined,
    editKey: header(req, 'x-edit-key') || undefined,
    clientToken: header(req, 'x-client-token') || undefined,
  };
}
