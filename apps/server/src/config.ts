import { resolve } from 'node:path';
import { parseTrustProxy, type TrustProxy } from './security';

const env = process.env;
export interface Config {
  port: number;
  publicBaseUrl: string;
  databaseUrl: string;
  dataDir: string;
  uploadLimitMb: number;
  s3: { endpoint: string; region: string; bucket: string; accessKey: string; secretKey: string } | null;
  ffmpegPath: string;
  adminToken: string;
  adminIps: string[];
  trustProxy: TrustProxy;
  corsOrigins: string[];
  /** Shown on the Terms / Privacy pages, e.g. an e-mail address for abuse and data requests. */
  siteContact: string;
  webDist: string;
}

export function loadConfig(overrides: Partial<Config> = {}): Config {
  return {
    port: Number(env.PORT ?? 8787),
    publicBaseUrl: env.PUBLIC_BASE_URL ?? 'http://localhost:8787',
    databaseUrl: env.DATABASE_URL ?? '',
    dataDir: resolve(env.DATA_DIR ?? '.data'),
    uploadLimitMb: Number(env.UPLOAD_LIMIT_MB ?? 12),
    s3: env.S3_ENDPOINT
      ? {
          endpoint: env.S3_ENDPOINT,
          region: env.S3_REGION ?? 'us-east-1',
          bucket: env.S3_BUCKET ?? 'christmas-wonderland',
          accessKey: env.S3_ACCESS_KEY ?? '',
          secretKey: env.S3_SECRET_KEY ?? '',
        }
      : null,
    ffmpegPath: env.FFMPEG_PATH ?? 'ffmpeg',
    adminToken: env.ADMIN_TOKEN ?? '',
    adminIps: (env.ADMIN_IPS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    siteContact: (env.SITE_CONTACT ?? '').slice(0, 200),
    corsOrigins: (env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    webDist: resolve(env.WEB_DIST ?? '../web/dist'),
    ...overrides,
  };
}
