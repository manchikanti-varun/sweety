import { vi } from 'vitest';
import { migrate } from '../../src/database/migrator.js';
import { createTestDatabase, type TestDatabase } from './testDatabase.js';

/**
 * Boots the real Express app against a fresh migrated database. The app reads
 * DATABASE_URL when its modules load, so the variable is set before importing.
 */
export async function createTestApp(extraEnv: Record<string, string> = {}) {
  const db: TestDatabase = await createTestDatabase();
  await migrate(db.pool);

  vi.stubEnv('DATABASE_URL', db.url);
  for (const [key, value] of Object.entries(extraEnv)) vi.stubEnv(key, value);
  vi.resetModules();

  const { default: app } = await import('../../src/app.js');
  const { closePool } = await import('../../src/config/database.js');

  return {
    app,
    db,
    close: async () => {
      await closePool();
      vi.unstubAllEnvs();
      await db.drop();
    },
  };
}
