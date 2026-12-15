import { readdirSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Db {
  query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  close(): Promise<void>;
  kind: 'postgres' | 'pglite';
}

/** Real PostgreSQL when DATABASE_URL is set, otherwise embedded PGlite (Postgres compiled to WASM). */
export async function openDb(databaseUrl: string, dataDir: string | null): Promise<Db> {
  if (databaseUrl) {
    const pg = await import('pg');
    const pool = new pg.default.Pool({ connectionString: databaseUrl, max: 10 });
    return { kind: 'postgres', query: (s, p) => pool.query(s, p as any[]) as any, close: () => pool.end() };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  let db;
  if (dataDir) {
    mkdirSync(dataDir, { recursive: true });
    db = new PGlite(dataDir);
  } else db = new PGlite();
  await db.waitReady;
  return {
    kind: 'pglite',
    query: (s, p) => db.query(s, p as any[]) as any,
    close: () => db.close(),
  };
}

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

export async function migrate(db: Db, log: (m: string) => void = () => {}) {
  await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  const done = new Set((await db.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
  for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue;
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    for (const stmt of sql.split(/;\s*\n/).map((s) => s.trim()).filter((s) => s && !/^--[^\n]*$/.test(s))) await db.query(stmt);
    await db.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    log('applied migration ' + file);
  }
}
