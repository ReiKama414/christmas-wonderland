import { join } from 'node:path';
import { loadConfig } from './config';
import { migrate, openDb } from './db';

const cfg = loadConfig();
const db = await openDb(cfg.databaseUrl, cfg.databaseUrl ? null : join(cfg.dataDir, 'pg'));
await migrate(db, console.log);
await db.close();
console.log('migrations complete');
