import { env } from '../env.js';
import { PostgresRepository } from './postgres.js';
import { SqliteRepository } from './sqlite.js';
import type { Repository } from './types.js';

let instance: Repository | null = null;

/** Lazily create the single Repository based on DB_DRIVER. */
export async function getRepo(): Promise<Repository> {
  if (instance) return instance;
  if (env.DB_DRIVER === 'sqlite') {
    instance = await new SqliteRepository(env.SQLITE_PATH).init();
    console.log(`[db] SQLite ready at ${env.SQLITE_PATH}`);
  } else {
    instance = new PostgresRepository(env.DATABASE_URL!);
    await instance.ping();
    console.log('[db] Postgres ready');
  }
  return instance;
}
