import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_MIGRATIONS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../migrations',
);

const MIGRATION_LOCK_KEY = 742001;

export function getPendingMigrations(files, appliedVersions) {
  const applied = appliedVersions instanceof Set ? appliedVersions : new Set(appliedVersions);
  return files
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .filter((file) => !applied.has(file));
}

export function splitSqlStatements(sql) {
  const withoutComments = sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');

  return withoutComments
    .split(';')
    .map((stmt) => stmt.trim())
    .filter((stmt) => stmt.length > 0);
}

export async function migrate(pool, logger, migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const { rows } = await client.query('SELECT version FROM schema_migrations');
    const appliedSet = new Set(rows.map((row) => row.version));

    const entries = await fs.readdir(migrationsDir);
    const pending = getPendingMigrations(entries, appliedSet);

    let appliedCount = 0;

    for (const file of pending) {
      logger.info({ file }, `migrate: applying ${file}`);
      const content = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      const statements = splitSqlStatements(content);

      await client.query('BEGIN');
      try {
        for (const stmt of statements) {
          const oneLine = stmt.replace(/\s+/g, ' ');
          logger.info({ file }, `migrate: ${oneLine}`);
          await client.query(stmt);
        }
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
        await client.query('COMMIT');
        appliedCount += 1;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    const total = appliedSet.size + appliedCount;
    logger.info({ count: appliedCount, total }, 'migrate: up to date');
    return { applied: appliedCount, total };
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    } catch {
      // connection closing will release session lock
    }
    client.release();
  }
}
