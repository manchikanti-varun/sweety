import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  GLUCOSE_MAX_MG_DL,
  GLUCOSE_MIN_MG_DL,
  MAX_READINGS_PER_DAY,
  READING_SLOT_NUMBERS,
} from '../../src/constants/readings.js';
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

function insertReading(
  userId: string,
  date: string,
  slot: number | null,
  value: number | null = 110,
  notes?: string,
) {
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

/** Lets the clock advance so "updated_at moved forward" is not decided by millisecond ties. */
const pause = () => db.pool.query('SELECT pg_sleep(0.05)');

/** Unique day per call so tests never collide with each other. */
let dayCounter = 0;
const nextDate = () => `2025-04-${String(++dayCounter).padStart(2, '0')}`;

describe('users table', () => {
  it('has the expected columns and types', async () => {
    const { rows } = await db.pool.query(
      `SELECT column_name, data_type, is_nullable FROM information_schema.columns
       WHERE table_name = 'users' ORDER BY column_name`,
    );
    expect(rows).toEqual([
      { column_name: 'created_at', data_type: 'timestamp with time zone', is_nullable: 'NO' },
      { column_name: 'email', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'id', data_type: 'uuid', is_nullable: 'NO' },
      { column_name: 'name', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'password_hash', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'updated_at', data_type: 'timestamp with time zone', is_nullable: 'NO' },
    ]);
  });

  it('stores a valid user with generated id and timestamps', async () => {
    const { rows } = await db.pool.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ('Asha', 'asha@example.com', 'hash') RETURNING *`,
    );
    expect(rows[0].id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(rows[0].created_at).toBeInstanceOf(Date);
    expect(rows[0].updated_at).toBeInstanceOf(Date);
  });

  it('rejects duplicate emails', async () => {
    await createUser('dup@example.com');
    expect(await sqlState(() => createUser('dup@example.com'))).toBe(UNIQUE_VIOLATION);
  });

  it('rejects emails that are not normalized, so case variants cannot coexist', async () => {
    expect(await sqlState(() => createUser('Mixed@Example.com'))).toBe(CHECK_VIOLATION);
    expect(await sqlState(() => createUser(' padded@example.com '))).toBe(CHECK_VIOLATION);
  });

  it('allows one account for varun@example.com and rejects every variation of it', async () => {
    expect(await sqlState(() => createUser('varun@example.com'))).toBe('ok');
    for (const variant of [
      'VARUN@example.com',
      'Varun@Example.com',
      ' varun@example.com',
      'varun@example.com ',
      '\tvarun@example.com',
      'varun@example.com\n',
      'varun@example.com', // exact duplicate
    ]) {
      expect(await sqlState(() => createUser(variant)), JSON.stringify(variant)).not.toBe('ok');
    }
    const { rows } = await db.pool.query(
      "SELECT count(*)::int AS n FROM users WHERE lower(btrim(email)) = 'varun@example.com'",
    );
    expect(rows[0].n).toBe(1);
  });

  it('rejects empty emails and emails containing any whitespace', async () => {
    expect(await sqlState(() => createUser(''))).toBe(CHECK_VIOLATION);
    expect(await sqlState(() => createUser('   '))).toBe(CHECK_VIOLATION);
    expect(await sqlState(() => createUser('a b@example.com'))).toBe(CHECK_VIOLATION);
  });

  it('rejects empty and whitespace-only names', async () => {
    expect(await sqlState(() => createUser('n1@example.com', ''))).toBe(CHECK_VIOLATION);
    expect(await sqlState(() => createUser('n2@example.com', '   '))).toBe(CHECK_VIOLATION);
    expect(await sqlState(() => createUser('n3@example.com', '\t\n'))).toBe(CHECK_VIOLATION);
    expect(await sqlState(() => createUser('n4@example.com', 'x'.repeat(101)))).toBe(
      CHECK_VIOLATION,
    );
  });

  it('rejects missing and empty password hashes', async () => {
    expect(
      await sqlState(() =>
        db.pool.query("INSERT INTO users (name, email) VALUES ('A', 'nohash@example.com')"),
      ),
    ).toBe(NOT_NULL_VIOLATION);
    expect(
      await sqlState(() =>
        db.pool.query(
          "INSERT INTO users (name, email, password_hash) VALUES ('A', 'empty@example.com', '')",
        ),
      ),
    ).toBe(CHECK_VIOLATION);
  });

  it('indexes email only through the unique constraint (no redundant index)', async () => {
    const { rows } = await db.pool.query(
      `SELECT indexname FROM pg_indexes WHERE tablename = 'users' ORDER BY indexname`,
    );
    expect(rows.map((r) => r.indexname)).toEqual(['users_email_unique', 'users_pkey']);
  });
});

describe('readings table: glucose range', () => {
  it('matches the 40 to 600 mg/dL constants', () => {
    expect(GLUCOSE_MIN_MG_DL).toBe(40);
    expect(GLUCOSE_MAX_MG_DL).toBe(600);
  });

  it.each([20, 30, 39, 601, 0, -1, 1000])('rejects %i', async (value) => {
    const userId = await createUser(`low${value}@example.com`.replace('-', 'neg'));
    expect(await sqlState(() => insertReading(userId, nextDate(), 1, value))).toBe(CHECK_VIOLATION);
  });

  it.each([40, 41, 599, 600])('accepts %i', async (value) => {
    const userId = await createUser(`ok${value}@example.com`);
    expect(await sqlState(() => insertReading(userId, nextDate(), 1, value))).toBe('ok');
  });

  it('rejects NULL', async () => {
    const userId = await createUser('nullglucose@example.com');
    expect(await sqlState(() => insertReading(userId, nextDate(), 1, null))).toBe(
      NOT_NULL_VIOLATION,
    );
  });

  it('stores whole numbers only (SMALLINT)', async () => {
    const { rows } = await db.pool.query(
      `SELECT data_type FROM information_schema.columns
       WHERE table_name = 'readings' AND column_name = 'glucose_mg_dl'`,
    );
    expect(rows[0].data_type).toBe('smallint');
  });

  it('uses the corrected constraint definition', async () => {
    const { rows } = await db.pool.query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
       WHERE conname = 'readings_glucose_range'`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].def).toMatch(/>= 40\).*<= 600/);
  });
});

describe('readings table: time slots', () => {
  it('stores the slot numbers defined in the central constants', () => {
    expect(Object.values(READING_SLOT_NUMBERS)).toEqual([1, 2, 3, 4]);
    expect(MAX_READINGS_PER_DAY).toBe(4);
  });

  it.each([0, 5, -1, 99])('rejects slot %i', async (slot) => {
    const userId = await createUser(`slot${slot}@example.com`.replace('-', 'neg'));
    expect(await sqlState(() => insertReading(userId, nextDate(), slot))).toBe(CHECK_VIOLATION);
  });

  it.each(Object.values(READING_SLOT_NUMBERS))('accepts slot %i', async (slot) => {
    const userId = await createUser(`slotok${slot}@example.com`);
    expect(await sqlState(() => insertReading(userId, nextDate(), slot))).toBe('ok');
  });

  it('rejects NULL slot', async () => {
    const userId = await createUser('nullslot@example.com');
    expect(await sqlState(() => insertReading(userId, nextDate(), null))).toBe(NOT_NULL_VIOLATION);
  });

  it('accepts all four slots for one user and date, then rejects any duplicate', async () => {
    const userId = await createUser('four@example.com');
    const date = nextDate();
    for (const slot of Object.values(READING_SLOT_NUMBERS)) {
      await insertReading(userId, date, slot);
    }
    for (const slot of Object.values(READING_SLOT_NUMBERS)) {
      expect(await sqlState(() => insertReading(userId, date, slot))).toBe(UNIQUE_VIOLATION);
    }
    const { rows } = await db.pool.query(
      'SELECT count(*)::int AS n FROM readings WHERE user_id = $1 AND reading_date = $2',
      [userId, date],
    );
    expect(rows[0].n).toBe(4);
  });

  it('lets another user or another date reuse the same slot', async () => {
    const a = await createUser('a@example.com');
    const b = await createUser('b@example.com');
    const day1 = nextDate();
    await insertReading(a, day1, 1);
    expect(await sqlState(() => insertReading(b, day1, 1))).toBe('ok');
    expect(await sqlState(() => insertReading(a, nextDate(), 1))).toBe('ok');
  });

  it('cannot create duplicates under concurrent inserts', async () => {
    const userId = await createUser('concurrent@example.com');
    const date = nextDate();
    const results = await Promise.all(
      Array.from({ length: 12 }, () => sqlState(() => insertReading(userId, date, 2))),
    );
    expect(results.filter((r) => r === 'ok')).toHaveLength(1);
    expect(results.filter((r) => r === UNIQUE_VIOLATION)).toHaveLength(11);
    const { rows } = await db.pool.query(
      'SELECT count(*)::int AS n FROM readings WHERE user_id = $1 AND reading_date = $2',
      [userId, date],
    );
    expect(rows[0].n).toBe(1);
  });
});

describe('readings table: other integrity rules', () => {
  it('stores a reading and returns reading_date as a plain date string', async () => {
    const userId = await createUser('reader@example.com');
    await insertReading(userId, '2025-03-01', 1, 95, 'fasting');
    const { rows } = await db.pool.query('SELECT * FROM readings WHERE user_id = $1', [userId]);
    expect(rows).toHaveLength(1);
    expect(rows[0].reading_date).toBe('2025-03-01');
    expect(rows[0].glucose_mg_dl).toBe(95);
  });

  it('keeps notes optional and nullable', async () => {
    const userId = await createUser('optionalnotes@example.com');
    await insertReading(userId, nextDate(), 1, 100);
    const { rows } = await db.pool.query('SELECT notes FROM readings WHERE user_id = $1', [userId]);
    expect(rows[0].notes).toBeNull();
  });

  it('rejects notes longer than 500 characters', async () => {
    const userId = await createUser('notes@example.com');
    expect(await sqlState(() => insertReading(userId, nextDate(), 1, 100, 'x'.repeat(501)))).toBe(
      CHECK_VIOLATION,
    );
  });

  it('rejects readings for unknown users', async () => {
    expect(
      await sqlState(() => insertReading('00000000-0000-0000-0000-000000000000', nextDate(), 1)),
    ).toBe(FK_VIOLATION);
  });

  it('deletes a user’s readings with the user', async () => {
    const userId = await createUser('cascade@example.com');
    await insertReading(userId, nextDate(), 1);
    await db.pool.query('DELETE FROM users WHERE id = $1', [userId]);
    const { rows } = await db.pool.query('SELECT 1 FROM readings WHERE user_id = $1', [userId]);
    expect(rows).toHaveLength(0);
  });
});

describe('timestamps', () => {
  it.each(['users', 'readings'])('%s timestamps are NOT NULL TIMESTAMPTZ', async (table) => {
    const { rows } = await db.pool.query(
      `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
       WHERE table_name = $1 AND column_name IN ('created_at', 'updated_at')
       ORDER BY column_name`,
      [table],
    );
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.data_type).toBe('timestamp with time zone');
      expect(row.is_nullable).toBe('NO');
      expect(row.column_default).toMatch(/now\(\)/);
    }
  });

  it('populates both timestamps on insert', async () => {
    const userId = await createUser('stamps@example.com');
    const { rows } = await db.pool.query('SELECT created_at, updated_at FROM users WHERE id = $1', [
      userId,
    ]);
    expect(rows[0].created_at).toBeInstanceOf(Date);
    expect(rows[0].updated_at).toBeInstanceOf(Date);
  });

  it('users: updated_at advances on update and created_at does not change', async () => {
    const id = await createUser('touch@example.com');
    const before = (await db.pool.query('SELECT * FROM users WHERE id = $1', [id])).rows[0];
    await pause();
    await db.pool.query("UPDATE users SET name = 'Renamed' WHERE id = $1", [id]);
    const after = (await db.pool.query('SELECT * FROM users WHERE id = $1', [id])).rows[0];
    expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
    expect(after.created_at.getTime()).toBe(before.created_at.getTime());
  });

  it('readings: updated_at advances on update and created_at does not change', async () => {
    const userId = await createUser('touchreading@example.com');
    const date = nextDate();
    await insertReading(userId, date, 1, 100);
    const read = () =>
      db.pool.query('SELECT * FROM readings WHERE user_id = $1 AND reading_date = $2', [
        userId,
        date,
      ]);
    const before = (await read()).rows[0];
    await pause();
    await db.pool.query('UPDATE readings SET glucose_mg_dl = 120 WHERE id = $1', [before.id]);
    const after = (await read()).rows[0];
    expect(after.glucose_mg_dl).toBe(120);
    expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
    expect(after.created_at.getTime()).toBe(before.created_at.getTime());
  });

  it('cannot be forced backwards by an explicit updated_at in the UPDATE', async () => {
    const id = await createUser('forced@example.com');
    const before = (await db.pool.query('SELECT updated_at FROM users WHERE id = $1', [id]))
      .rows[0];
    await pause();
    await db.pool.query("UPDATE users SET name = 'X', updated_at = '2000-01-01' WHERE id = $1", [
      id,
    ]);
    const after = (await db.pool.query('SELECT updated_at FROM users WHERE id = $1', [id])).rows[0];
    expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
  });

  it('shares one reusable trigger function', async () => {
    const { rows } = await db.pool.query(
      `SELECT c.relname FROM pg_trigger t
       JOIN pg_class c ON c.oid = t.tgrelid
       JOIN pg_proc p ON p.oid = t.tgfoid
       WHERE p.proname = 'set_updated_at' AND NOT t.tgisinternal ORDER BY c.relname`,
    );
    expect(rows.map((r) => r.relname)).toEqual(['readings', 'users']);
  });
});

describe('indexes', () => {
  it('has only the primary key and the unique constraint on readings', async () => {
    const { rows } = await db.pool.query(
      `SELECT indexname FROM pg_indexes WHERE tablename = 'readings' ORDER BY indexname`,
    );
    expect(rows.map((r) => r.indexname)).toEqual([
      'readings_pkey',
      'readings_user_date_slot_unique',
    ]);
  });

  it('serves per-user date lookups from an index', async () => {
    const { rows } = await db.pool.query(
      `SELECT indexdef FROM pg_indexes WHERE tablename = 'readings' AND indexdef ILIKE '%user_id, reading_date, slot%'`,
    );
    expect(rows).toHaveLength(1);
  });

  // Seed enough rows that the planner prefers an index, then check the plans.
  describe('query plans', () => {
    let userId: string;

    beforeAll(async () => {
      userId = await createUser('plans@example.com');
      await db.pool.query(
        `INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl)
         SELECT $1, d::date, s, 100
         FROM generate_series('2020-01-01'::date, '2024-12-31'::date, '1 day') AS d,
              generate_series(1, 4) AS s`,
        [userId],
      );
      // Other users' rows so the user_id filter is selective.
      await db.pool.query(
        `INSERT INTO users (name, email, password_hash)
         SELECT 'U' || g, 'bulk' || g || '@example.com', 'h' FROM generate_series(1, 200) g`,
      );
      await db.pool.query(
        `INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl)
         SELECT u.id, d::date, 1, 100 FROM users u,
                generate_series('2024-01-01'::date, '2024-03-31'::date, '1 day') d
         WHERE u.email LIKE 'bulk%'`,
      );
      await db.pool.query('ANALYZE readings');
      await db.pool.query('ANALYZE users');
    });

    async function plan(sql: string, params: unknown[]): Promise<string> {
      const { rows } = await db.pool.query(`EXPLAIN ${sql}`, params);
      return rows.map((r) => r['QUERY PLAN']).join('\n');
    }

    it('login lookup by normalized email uses the unique index', async () => {
      // The test table is tiny, so the planner would pick a seq scan on cost alone.
      // Disabling it shows that the index is available for this query shape.
      const client = await db.pool.connect();
      try {
        await client.query('SET enable_seqscan = off');
        const { rows } = await client.query('EXPLAIN SELECT * FROM users WHERE email = $1', [
          'plans@example.com',
        ]);
        expect(rows.map((r) => r['QUERY PLAN']).join('\n')).toMatch(/users_email_unique/);
      } finally {
        client.release();
      }
    });

    it('lookup of one day for one user uses the index, not a seq scan', async () => {
      const text = await plan('SELECT * FROM readings WHERE user_id = $1 AND reading_date = $2', [
        userId,
        '2024-06-15',
      ]);
      expect(text).toMatch(/readings_user_date_slot_unique/);
      expect(text).not.toMatch(/Seq Scan/);
    });

    it('history ordered by date needs no sort step', async () => {
      const text = await plan(
        'SELECT * FROM readings WHERE user_id = $1 ORDER BY reading_date DESC, slot DESC LIMIT 20',
        [userId],
      );
      expect(text).toMatch(/readings_user_date_slot_unique/);
      expect(text).not.toMatch(/Sort/);
    });

    it('monthly date-range query uses the index', async () => {
      const text = await plan(
        'SELECT * FROM readings WHERE user_id = $1 AND reading_date >= $2 AND reading_date < $3',
        [userId, '2024-03-01', '2024-04-01'],
      );
      expect(text).toMatch(/readings_user_date_slot_unique/);
      expect(text).not.toMatch(/Seq Scan/);
    });
  });
});

describe('date handling', () => {
  it('uses the DATE type for reading_date', async () => {
    const { rows } = await db.pool.query(
      `SELECT data_type FROM information_schema.columns
       WHERE table_name = 'readings' AND column_name = 'reading_date'`,
    );
    expect(rows[0].data_type).toBe('date');
  });

  // The default pg parser would turn DATE into a Date at local midnight, which
  // moves the calendar day in some zones. The app's parser must not.
  it.each(['UTC', 'Asia/Kolkata', 'America/Los_Angeles', 'Pacific/Kiritimati', 'Etc/GMT+12'])(
    'returns reading_date unchanged as a string with session timezone %s',
    async (zone) => {
      const client = await db.pool.connect();
      try {
        await client.query(`SET TIME ZONE '${zone}'`);
        const userId = await createUser(
          `tz-${zone.replace(/[^a-z]/gi, '').toLowerCase()}@example.com`,
        );
        const date = '2025-12-31';
        await client.query(
          `INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl) VALUES ($1, $2, 1, 100)`,
          [userId, date],
        );
        const { rows } = await client.query(
          'SELECT reading_date FROM readings WHERE user_id = $1',
          [userId],
        );
        expect(typeof rows[0].reading_date).toBe('string');
        expect(rows[0].reading_date).toBe(date);
        // JSON round trip must not change it either.
        expect(JSON.parse(JSON.stringify(rows[0])).reading_date).toBe(date);
      } finally {
        client.release();
      }
    },
  );

  it('returns timestamps as instants that keep their timezone information', async () => {
    const client = await db.pool.connect();
    try {
      await client.query("SET TIME ZONE 'Asia/Kolkata'");
      const { rows } = await client.query("SELECT '2025-01-01 05:30:00+05:30'::timestamptz AS at");
      expect((rows[0].at as Date).toISOString()).toBe('2025-01-01T00:00:00.000Z');
    } finally {
      client.release();
    }
  });
});
