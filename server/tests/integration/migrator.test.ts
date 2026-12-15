import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate, migrationStatus } from '../../src/database/migrator.js';
import { createTestDatabase, type TestDatabase } from '../helpers/testDatabase.js';

describe('migration runner', () => {
  let db: TestDatabase;
  let dir: string;

  beforeAll(async () => {
    db = await createTestDatabase();
    dir = await mkdtemp(path.join(os.tmpdir(), 'sweety-mig-'));
    await writeFile(path.join(dir, '0001_create_a.sql'), 'CREATE TABLE a (id INT PRIMARY KEY);');
  });

  afterAll(async () => {
    await db.drop();
    await rm(dir, { recursive: true, force: true });
  });

  it('applies pending migrations once and records them', async () => {
    expect(await migrate(db.pool, dir)).toEqual(['0001_create_a.sql']);
    expect(await migrate(db.pool, dir)).toEqual([]);
    expect(await migrationStatus(db.pool, dir)).toEqual([
      { name: '0001_create_a.sql', applied: true },
    ]);
  });

  it('rolls back a failing migration and leaves earlier ones applied', async () => {
    await writeFile(
      path.join(dir, '0002_broken.sql'),
      'CREATE TABLE b (id INT); SELECT * FROM does_not_exist;',
    );
    await expect(migrate(db.pool, dir)).rejects.toThrow(/0002_broken\.sql failed/);

    const { rows } = await db.pool.query("SELECT to_regclass('public.b') AS t");
    expect(rows[0].t).toBeNull();
    expect((await migrationStatus(db.pool, dir)).map((m) => m.applied)).toEqual([true, false]);
    await rm(path.join(dir, '0002_broken.sql'));
  });

  it('refuses to run when an applied migration was edited', async () => {
    await writeFile(path.join(dir, '0001_create_a.sql'), 'CREATE TABLE a (id BIGINT PRIMARY KEY);');
    await expect(migrate(db.pool, dir)).rejects.toThrow(/modified after being applied/);
  });

  it('rejects badly named migration files', async () => {
    const bad = await mkdtemp(path.join(os.tmpdir(), 'sweety-mig-bad-'));
    await writeFile(path.join(bad, 'create_users.sql'), 'SELECT 1;');
    await expect(migrate(db.pool, bad)).rejects.toThrow(/Invalid migration file name/);
    await rm(bad, { recursive: true, force: true });
  });
});
