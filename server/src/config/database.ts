import pg from 'pg';
import { env } from './env.js';
import { logger } from './logger.js';

// Keep calendar dates (DATE columns) as 'YYYY-MM-DD' strings. The default parser
// builds a JS Date in the server's local timezone, which can shift the day.
const DATE_OID = 1082;
pg.types.setTypeParser(DATE_OID, (value) => value);

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  ssl: env.DATABASE_SSL ? { rejectUnauthorized: true } : false,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

// Idle clients can emit errors (e.g. the database restarts). Without a listener
// Node would crash the process.
pool.on('error', (error) => {
  logger.error({ err: error }, 'Unexpected error on idle PostgreSQL client');
});

/** Returns true when the database answers a trivial query. */
export async function isDatabaseReachable(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (error) {
    logger.warn({ err: error }, 'Database health check failed');
    return false;
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
