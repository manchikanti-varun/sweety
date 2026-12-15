import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { inject } from 'vitest';
import { configurePgTypeParsers } from '../../src/config/pgTypes.js';

export interface TestDatabase {
  pool: pg.Pool;
  url: string;
  drop: () => Promise<void>;
}

// Use the application's own type parsers so tests see what the app sees.
configurePgTypeParsers();

/** Creates an empty, uniquely named database on the shared test server. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const adminUrl = inject('pgAdminUrl');
  const name = `sweety_test_${randomBytes(6).toString('hex')}`;

  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();

  const url = adminUrl.replace(/\/postgres$/, `/${name}`);
  const pool = new pg.Pool({ connectionString: url, max: 5 });

  return {
    pool,
    url,
    drop: async () => {
      await pool.end();
      const cleanup = new pg.Client({ connectionString: adminUrl });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await cleanup.end();
    },
  };
}
