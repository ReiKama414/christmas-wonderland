import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import type { Config } from './config';

export interface Storage {
  put(key: string, body: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<{ stream: Readable; mime?: string } | null>;
  kind: 'local' | 's3';
}

const SAFE_KEY = /^[a-zA-Z0-9/_\-.]+$/;

export async function openStorage(cfg: Config): Promise<Storage> {
  if (cfg.s3) {
    const { S3Client, PutObjectCommand, GetObjectCommand } = await import('@aws-sdk/client-s3');
    const client = new S3Client({
      endpoint: cfg.s3.endpoint,
      region: cfg.s3.region,
      forcePathStyle: true,
      credentials: { accessKeyId: cfg.s3.accessKey, secretAccessKey: cfg.s3.secretKey },
    });
    const bucket = cfg.s3.bucket;
    return {
      kind: 's3',
      async put(key, body, mime) {
        await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: mime }));
      },
      async get(key) {
        if (!SAFE_KEY.test(key) || key.includes('..')) return null;
        try {
          const r = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
          return { stream: r.Body as Readable, mime: r.ContentType };
        } catch {
          return null;
        }
      },
    };
  }
  const root = join(cfg.dataDir, 'uploads');
  mkdirSync(root, { recursive: true });
  return {
    kind: 'local',
    async put(key, body) {
      const p = join(root, key);
      mkdirSync(join(p, '..'), { recursive: true });
      writeFileSync(p, body);
    },
    async get(key) {
      if (!SAFE_KEY.test(key) || key.includes('..')) return null;
      const p = join(root, key);
      if (!existsSync(p)) return null;
      return { stream: createReadStream(p) };
    },
  };
}
