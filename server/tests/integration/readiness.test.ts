import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestDatabase, type TestDatabase } from '../helpers/testDatabase.js';

// The app's pool reads DATABASE_URL when the module loads, so point it at the
// real test database before importing anything that uses it.
let db: TestDatabase;
let database: Awaited<ReturnType<typeof loadDatabase>>;
const loadDatabase = () => import('../../src/config/database.js');

beforeAll(async () => {
  db = await createTestDatabase();
  vi.stubEnv('DATABASE_URL', db.url);
  vi.resetModules();
  database = await loadDatabase();
});

afterAll(async () => {
  await database.closePool();
  vi.unstubAllEnvs();
  await db.drop();
});

describe('database connectivity', () => {
  it('reports the database as reachable through the app pool', async () => {
    expect(await database.isDatabaseReachable()).toBe(true);
  });

  it('serves GET /api/health/ready with 200 against a live database', async () => {
    const { default: request } = await import('supertest');
    const { default: app } = await import('../../src/app.js');
    const res = await request(app).get('/api/health/ready');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ status: 'ready', database: 'up' });
  });

  it('reports unreachable when the database refuses connections', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://x:y@127.0.0.1:1/none');
    vi.resetModules();
    const bad = await import('../../src/config/database.js');
    expect(await bad.isDatabaseReachable()).toBe(false);
    await bad.closePool();
  });
});
