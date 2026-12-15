import { copyFile, mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_MIGRATIONS_DIR,
  loadMigrations,
  migrate,
  migrationStatus,
} from '../../src/database/migrator.js';
import { createTestDatabase, type TestDatabase } from '../helpers/testDatabase.js';

const PART_1_MIGRATIONS = ['0001_create_users.sql', '0002_create_readings.sql'];
const GLUCOSE_FIX = '0003_enforce_glucose_range_40_600.sql';
const USERS_FIX = '0004_harden_users_text_constraints.sql';

const tempDirs: string[] = [];
const databases: TestDatabase[] = [];

/** A directory holding only the named files from the real migrations folder. */
async function migrationsSubset(names: string[]): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'sweety-subset-'));
  tempDirs.push(dir);
  for (const name of names)
    await copyFile(path.join(DEFAULT_MIGRATIONS_DIR, name), path.join(dir, name));
  return dir;
}

async function freshDb(): Promise<TestDatabase> {
  const db = await createTestDatabase();
  databases.push(db);
  return db;
}

async function state(sqlState: () => Promise<unknown>): Promise<string> {
  try {
    await sqlState();
    return 'ok';
  } catch (error) {
    return (error as { code: string }).code;
  }
}

afterAll(async () => {
  for (const db of databases) await db.drop();
  for (const dir of tempDirs) await rm(dir, { recursive: true, force: true });
});

describe('migration files', () => {
  it('are numbered consecutively with no gaps', async () => {
    const names = (await readdir(DEFAULT_MIGRATIONS_DIR)).filter((n) => n.endsWith('.sql')).sort();
    expect(names.map((n) => Number(n.slice(0, 4)))).toEqual(names.map((_, i) => i + 1));
  });

  it('keep the Part 1 migrations byte-for-byte (checksums pinned)', async () => {
    const migrations = await loadMigrations();
    const checksums = Object.fromEntries(migrations.map((m) => [m.name, m.checksum]));
    // If these change, an already-applied migration was edited. Add a new migration instead.
    expect(checksums['0001_create_users.sql']).toBe(
      'e006e00433e00d4d2ee90bafdd03a784e857b74da29a49341d573a5295bd589c',
    );
    expect(checksums['0002_create_readings.sql']).toBe(
      '2f2dcd2f3c98da6352ca44cf62f45f09dceae3e244378a672d05d260474a5c11',
    );
  });
});

describe('fresh database', () => {
  it('applies every migration, and re-running is a safe no-op', async () => {
    const db = await freshDb();
    const all = (await loadMigrations()).map((m) => m.name);

    expect(await migrate(db.pool)).toEqual(all);
    expect(await migrate(db.pool)).toEqual([]);
    expect(await migrate(db.pool)).toEqual([]);
    expect((await migrationStatus(db.pool)).every((m) => m.applied)).toBe(true);

    const { rows } = await db.pool.query('SELECT count(*)::int AS n FROM schema_migrations');
    expect(rows[0].n).toBe(all.length);
  });

  it('can run concurrently from two processes without double-applying', async () => {
    const db = await freshDb();
    const [a, b] = await Promise.all([migrate(db.pool), migrate(db.pool)]);
    const all = (await loadMigrations()).map((m) => m.name);
    expect([...a, ...b].sort()).toEqual([...all].sort());
  });
});

describe('upgrading a database that has the Part 1 migrations', () => {
  it('applies only the corrections and keeps existing data and checksums', async () => {
    const db = await freshDb();
    const part1Dir = await migrationsSubset(PART_1_MIGRATIONS);
    await migrate(db.pool, part1Dir);

    const before = (
      await db.pool.query('SELECT name, checksum, applied_at FROM schema_migrations ORDER BY name')
    ).rows;

    const { rows: users } = await db.pool.query(
      `INSERT INTO users (name, email, password_hash) VALUES ('Old', 'old@example.com', 'h') RETURNING id`,
    );
    await db.pool.query(
      `INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl)
       VALUES ($1, '2025-01-01', 1, 40), ($1, '2025-01-01', 2, 600), ($1, '2025-01-02', 1, 120)`,
      [users[0].id],
    );
    // Part 1 allowed 20, which is the bug being corrected.
    expect(
      await state(() =>
        db.pool.query(
          `INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl) VALUES ($1, '2025-01-03', 1, 20)`,
          [users[0].id],
        ),
      ),
    ).toBe('ok');
    await db.pool.query(`DELETE FROM readings WHERE glucose_mg_dl = 20`);

    expect(await migrate(db.pool)).toEqual([GLUCOSE_FIX, USERS_FIX]);
    expect(await migrate(db.pool)).toEqual([]);

    const after = (
      await db.pool.query('SELECT name, checksum, applied_at FROM schema_migrations ORDER BY name')
    ).rows;
    expect(after.slice(0, 2)).toEqual(before);

    const { rows } = await db.pool.query('SELECT count(*)::int AS n FROM readings');
    expect(rows[0].n).toBe(3);

    expect(
      await state(() =>
        db.pool.query(
          `INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl) VALUES ($1, '2025-01-03', 1, 20)`,
          [users[0].id],
        ),
      ),
    ).toBe('23514');
  });

  it('refuses to upgrade over out-of-range readings, explains why, and changes nothing', async () => {
    const db = await freshDb();
    await migrate(db.pool, await migrationsSubset(PART_1_MIGRATIONS));
    const { rows: users } = await db.pool.query(
      `INSERT INTO users (name, email, password_hash) VALUES ('Old', 'old@example.com', 'h') RETURNING id`,
    );
    await db.pool.query(
      `INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl)
       VALUES ($1, '2025-01-01', 1, 25), ($1, '2025-01-01', 2, 100)`,
      [users[0].id],
    );

    const error = await migrate(db.pool).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    const message = (error as Error).message;
    expect(message).toContain(GLUCOSE_FIX);
    expect(message).toMatch(/1 existing reading\(s\) are outside it/);
    expect(message).toMatch(/No data was changed/);
    expect(message).toMatch(/SELECT id, user_id, reading_date, slot, glucose_mg_dl FROM readings/);

    // Data untouched, migration not recorded, old constraint still in place.
    const values = await db.pool.query('SELECT glucose_mg_dl FROM readings ORDER BY slot');
    expect(values.rows.map((r) => r.glucose_mg_dl)).toEqual([25, 100]);
    const status = await migrationStatus(db.pool);
    expect(status.find((m) => m.name === GLUCOSE_FIX)?.applied).toBe(false);
    const { rows: def } = await db.pool.query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'readings_glucose_range'`,
    );
    expect(def[0].def).toMatch(/>= 20/);

    // After the operator resolves the row deliberately, the migration succeeds.
    await db.pool.query('UPDATE readings SET glucose_mg_dl = 45 WHERE glucose_mg_dl = 25');
    expect(await migrate(db.pool)).toEqual([GLUCOSE_FIX, USERS_FIX]);
  });

  it('refuses to harden users when whitespace emails already exist, without changing them', async () => {
    const db = await freshDb();
    await migrate(db.pool, await migrationsSubset([...PART_1_MIGRATIONS, GLUCOSE_FIX]));
    await db.pool.query(
      `INSERT INTO users (name, email, password_hash) VALUES ('Tab', E'\\ttab@example.com', 'h')`,
    );

    await expect(migrate(db.pool)).rejects.toThrow(new RegExp(`${USERS_FIX} failed`));

    const { rows } = await db.pool.query('SELECT email FROM users');
    expect(rows).toEqual([{ email: '\ttab@example.com' }]);
    expect((await migrationStatus(db.pool)).find((m) => m.name === USERS_FIX)?.applied).toBe(false);

    await db.pool.query(`UPDATE users SET email = 'tab@example.com'`);
    expect(await migrate(db.pool)).toEqual([USERS_FIX]);
  });
});
