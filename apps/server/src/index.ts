import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from './app';
import { loadConfig } from './config';
import { openDb } from './db';
import { openStorage } from './storage';

// optional .env (server dir or repo root); real environment variables win
for (const f of ['.env', '../../.env']) {
  if (existsSync(f)) {
    process.loadEnvFile(f);
    break;
  }
}
const cfg = loadConfig();
const db = await openDb(cfg.databaseUrl, cfg.databaseUrl ? null : join(cfg.dataDir, 'pg'));
const storage = await openStorage(cfg);
const { app } = await buildApp({ cfg, db, storage, logger: true });
await app.listen({ port: cfg.port, host: '0.0.0.0' });
app.log.info(`Christmas Wonderland API on :${cfg.port} (db=${db.kind}, storage=${storage.kind})`);

const shutdown = async () => {
  await app.close();
  await db.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
