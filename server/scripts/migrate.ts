import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { Pool } from 'pg';
import { getRepo } from '../src/db/index.js';
import { env } from '../src/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main(): Promise<void> {
  if (env.DB_DRIVER === 'sqlite') {
    const repo = await getRepo();
    await repo.ping();
    console.log('[migrate] SQLite schema is up to date.');
    return;
  }

  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required when DB_DRIVER=postgres');
  }
  const sql = readFileSync(path.resolve(__dirname, '../schema.sql'), 'utf8');
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  try {
    await pool.query(sql);
    console.log('[migrate] Postgres schema applied (meetings, segments, action_items, highlights).');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[migrate] failed:', err);
  process.exit(1);
});
