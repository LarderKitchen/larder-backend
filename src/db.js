import pg from 'pg';

export function parseDbUrl(databaseUrl) {
  const parsed = new URL(databaseUrl);
  return {
    db_host: parsed.hostname,
    db_name: parsed.pathname.replace(/^\//, ''),
  };
}

export function createPool(databaseUrl = process.env.DATABASE_URL, poolMax = process.env.DB_POOL_MAX) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }
  const max = Number(poolMax) || 10;
  return new pg.Pool({
    connectionString: databaseUrl,
    max,
  });
}
