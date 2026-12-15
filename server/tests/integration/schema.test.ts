import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate } from '../../src/database/migrator.js';
import { createTestDatabase, type TestDatabase } from '../helpers/testDatabase.js';

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase();
  await migrate(db.pool);
});

afterAll(async () => {
  await db.drop();
});

async function createUser(email: string, name = 'Test User'): Promise<string> {
  const { rows } = await db.pool.query<{ id: string }>(
    'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id',
    [name, email, '$2b$12$hashedvalue'],
  );
  return rows[0]!.id;
}

function insertReading(userId: string, date: string, slot: number, value = 110, notes?: string) {
  return db.pool.query(
    `INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl, notes)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, date, slot, value, notes ?? null],
  );
}

/** Resolves to the PostgreSQL error code, or 'ok' when the statement succeeded. */
async function sqlState(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
    return 'ok';
  } catch (error) {
    return (error as { code: string }).code;
  }
}

const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';
const FK_VIOLATION = '23503';
const NOT_NULL_VIOLATION = '23502';

describe('users table', () => {
  it('stores a valid user with generated id and timestamps', async () => {
    const { rows } = await db.pool.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ('Asha', 'asha@example.com', 'hash') RETURNING *`,
    );
    expect(rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(rows[0].created_at).toBeInstanceOf(Date);
  });

  it('rejects duplicate emails', async () => {
    await createUser('dup@example.com');
    expect(await sqlState(() => createUser('dup@example.com'))).toBe(UNIQUE_VIOLATION);
  });

  it('rejects emails that are not normalized, so case variants cannot coexist', async () => {
    expect(await sqlState(() => createUser('Mixed@Example.com'))).toBe(CHECK_VIOLATION);
    expect(await sqlState(() => createUser(' padded@example.com '))).toBe(CHECK_VIOLATION);
  });

  it('rejects blank names and missing password hashes', async () => {
    expect(await sqlState(() => createUser('blank@example.com', '   '))).toBe(CHECK_VIOLATION);
    expect(
      await sqlState(() =>
        db.pool.query("INSERT INTO users (name, email) VALUES ('A', 'nohash@example.com')"),
      ),
    ).toBe(NOT_NULL_VIOLATION);
  });

  it('updates updated_at automatically', async () => {
    const id = await createUser('touch@example.com');
    const before = await db.pool.query('SELECT updated_at FROM users WHERE id = $1', [id]);
    await db.pool.query("UPDATE users SET name = 'Renamed' WHERE id = $1", [id]);
    const after = await db.pool.query('SELECT updated_at FROM users WHERE id = $1', [id]);
    expect(after.rows[0].updated_at.getTime()).toBeGreaterThan(before.rows[0].updated_at.getTime());
  });
});

describe('readings table', () => {
  it('stores a reading and returns reading_date as a plain date string', async () => {
    const userId = await createUser('reader@example.com');
    await insertReading(userId, '2025-03-01', 1, 95, 'fasting');
    const { rows } = await db.pool.query('SELECT * FROM readings WHERE user_id = $1', [userId]);
    expect(rows).toHaveLength(1);
    expect(rows[0].reading_date).toBe('2025-03-01');
    expect(rows[0].glucose_mg_dl).toBe(95);
  });

  it('allows four slots per day and rejects a duplicate slot', async () => {
    const userId = await createUser('four@example.com');
    for (const slot of [1, 2, 3, 4]) await insertReading(userId, '2025-03-02', slot);
    expect(await sqlState(() => insertReading(userId, '2025-03-02', 2))).toBe(UNIQUE_VIOLATION);
  });

  it('rejects a fifth reading in one day via the slot range', async () => {
    const userId = await createUser('five@example.com');
    expect(await sqlState(() => insertReading(userId, '2025-03-03', 5))).toBe(CHECK_VIOLATION);
    expect(await sqlState(() => insertReading(userId, '2025-03-03', 0))).toBe(CHECK_VIOLATION);
  });

  it('lets different users and different days reuse the same slot', async () => {
    const a = await createUser('a@example.com');
    const b = await createUser('b@example.com');
    await insertReading(a, '2025-03-04', 1);
    await insertReading(b, '2025-03-04', 1);
    await insertReading(a, '2025-03-05', 1);
  });

  it('rejects out-of-range glucose values', async () => {
    const userId = await createUser('range@example.com');
    expect(await sqlState(() => insertReading(userId, '2025-03-06', 1, 19))).toBe(CHECK_VIOLATION);
    expect(await sqlState(() => insertReading(userId, '2025-03-06', 1, 601))).toBe(CHECK_VIOLATION);
    expect(await sqlState(() => insertReading(userId, '2025-03-06', 1, 20))).toBe('ok');
    expect(await sqlState(() => insertReading(userId, '2025-03-06', 2, 600))).toBe('ok');
  });

  it('rejects notes longer than 500 characters', async () => {
    const userId = await createUser('notes@example.com');
    expect(await sqlState(() => insertReading(userId, '2025-03-07', 1, 100, 'x'.repeat(501)))).toBe(
      CHECK_VIOLATION,
    );
  });

  it('rejects readings for unknown users', async () => {
    expect(
      await sqlState(() => insertReading('00000000-0000-0000-0000-000000000000', '2025-03-08', 1)),
    ).toBe(FK_VIOLATION);
  });

  it('deletes a user’s readings with the user', async () => {
    const userId = await createUser('cascade@example.com');
    await insertReading(userId, '2025-03-09', 1);
    await db.pool.query('DELETE FROM users WHERE id = $1', [userId]);
    const { rows } = await db.pool.query('SELECT 1 FROM readings WHERE user_id = $1', [userId]);
    expect(rows).toHaveLength(0);
  });

  it('serves per-user date lookups from an index', async () => {
    const { rows } = await db.pool.query(
      `SELECT indexdef FROM pg_indexes WHERE tablename = 'readings' AND indexdef ILIKE '%user_id, reading_date, slot%'`,
    );
    expect(rows).toHaveLength(1);
  });
});
