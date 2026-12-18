import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertSeedAllowed,
  DEFAULT_DEMO_ACCOUNT,
  DEMO_USER_ID,
  demoAccountFromEnv,
  DemoSeedError,
  planDemoReadings,
  seedDemoData,
} from '../../src/database/demoSeed.js';
import { addDays, previousMonthRange } from '../../src/utils/dates.js';
import { createTestApp } from '../helpers/testApp.js';

let testApp: Awaited<ReturnType<typeof createTestApp>>;
const TODAY = '2026-10-15';
const account = DEFAULT_DEMO_ACCOUNT;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

const query = <T extends object>(sql: string, params: unknown[] = []) =>
  testApp.db.pool.query<T>(sql, params).then((result) => result.rows);

const demoReadings = (date: string) =>
  query<{ slot: number; glucose_mg_dl: number }>(
    'SELECT slot, glucose_mg_dl FROM readings WHERE user_id = $1 AND reading_date = $2 ORDER BY slot',
    [DEMO_USER_ID, date],
  );

describe('the sample plan', () => {
  it('covers today, the last 60 days and the whole previous month, never the future', () => {
    for (const today of ['2026-10-15', '2026-01-03', '2024-03-01', '2027-03-31', '2028-12-31']) {
      const { startDate, endDate, readings } = planDemoReadings(today);
      const previous = previousMonthRange(today);
      expect(endDate).toBe(today);
      expect(startDate <= addDays(today, -59) && startDate <= previous.startDate).toBe(true);
      expect(readings.every((r) => r.date >= startDate && r.date <= today)).toBe(true);
      expect(
        readings.every((r) => r.value >= 40 && r.value <= 600 && Number.isInteger(r.value)),
      ).toBe(true);
      const keys = readings.map((r) => `${r.date}:${r.slot}`);
      expect(new Set(keys).size).toBe(keys.length);
      const inPreviousMonth = readings.filter(
        (r) => r.date >= previous.startDate && r.date <= previous.endDate,
      );
      expect(inPreviousMonth.length, today).toBeGreaterThan(100);
    }
  });

  it('is deterministic and varied: full, three-reading, two-reading and empty days', () => {
    const first = planDemoReadings(TODAY);
    expect(planDemoReadings(TODAY)).toEqual(first);

    const perDay = new Map<string, number>();
    for (let d = first.startDate; d <= TODAY; d = addDays(d, 1)) perDay.set(d, 0);
    for (const r of first.readings) perDay.set(r.date, perDay.get(r.date)! + 1);
    const counts = [...perDay.values()];
    expect(counts.filter((n) => n === 4).length).toBeGreaterThan(30);
    expect(counts.filter((n) => n === 3).length).toBeGreaterThan(3);
    expect(counts.filter((n) => n === 2).length).toBeGreaterThan(0);
    expect(counts.filter((n) => n === 0).length).toBeGreaterThan(0);
    // A real gap inside the last 30 days, and a well-filled last week.
    expect([...perDay].some(([d, n]) => n === 0 && d >= addDays(TODAY, -29))).toBe(true);
    expect(
      [...perDay].filter(([d]) => d >= addDays(TODAY, -7) && d < TODAY).every(([, n]) => n >= 3),
    ).toBe(true);
    // Not one value repeated.
    expect(new Set(first.readings.map((r) => r.value)).size).toBeGreaterThan(40);
  });
});

describe('seeding the database', () => {
  let otherUserId: string;

  beforeAll(async () => {
    const res = await request(testApp.app)
      .post('/api/auth/register')
      .send({ name: 'Other Patient', email: 'other@example.com', password: 'other password 1' });
    otherUserId = res.body.data.user.id;
    await query(
      'INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl) VALUES ($1, $2, 1, 222)',
      [otherUserId, TODAY],
    );
  });

  it('creates the demo account with a bcrypt hash and the planned readings', async () => {
    const result = await seedDemoData(testApp.db.pool, account, TODAY);
    const plan = planDemoReadings(TODAY);

    expect(result).toEqual({
      accountCreated: true,
      email: 'demo@example.com',
      startDate: plan.startDate,
      endDate: TODAY,
      inserted: plan.readings.length,
      preserved: 0,
      totalReadings: plan.readings.length,
    });

    const [user] = await query<{ id: string; name: string; password_hash: string }>(
      'SELECT id, name, password_hash FROM users WHERE email = $1',
      ['demo@example.com'],
    );
    expect(user!.id).toBe(DEMO_USER_ID);
    expect(user!.name).toBe('Aarav Sharma');
    expect(user!.password_hash).toMatch(/^\$2[aby]\$\d{2}\$/);
    expect(user!.password_hash).not.toContain(account.password);
    expect(await bcrypt.compare(account.password, user!.password_hash)).toBe(true);
  });

  it('gives today 98, 124 and 158 (average 126.7, dinner empty) and a full yesterday', async () => {
    expect(await demoReadings(TODAY)).toEqual([
      { slot: 1, glucose_mg_dl: 98 },
      { slot: 2, glucose_mg_dl: 124 },
      { slot: 3, glucose_mg_dl: 158 },
    ]);
    expect((await demoReadings(addDays(TODAY, -1))).map((r) => r.slot)).toEqual([1, 2, 3, 4]);

    const login = await request(testApp.app)
      .post('/api/auth/login')
      .send({ email: account.email, password: account.password });
    expect(login.status).toBe(200);
    const cookie = (login.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    const daily = await request(testApp.app)
      .get(`/api/reports/daily?date=${TODAY}`)
      .set('Cookie', cookie);
    expect(daily.body.data.summary).toEqual({ highest: 158, lowest: 98, average: 126.7, count: 3 });
  });

  it('keeps every stored value in range, in the past and one per slot', async () => {
    const [stats] = await query<{ outside: number; future: number; duplicates: number }>(
      `SELECT
         count(*) FILTER (WHERE glucose_mg_dl NOT BETWEEN 40 AND 600)::int AS outside,
         count(*) FILTER (WHERE reading_date > $2)::int AS future,
         (SELECT count(*)::int FROM (SELECT 1 FROM readings WHERE user_id = $1
            GROUP BY reading_date, slot HAVING count(*) > 1) d) AS duplicates
       FROM readings WHERE user_id = $1`,
      [DEMO_USER_ID, TODAY],
    );
    expect(stats).toEqual({ outside: 0, future: 0, duplicates: 0 });
  });

  it('can run again: no duplicates, edited readings and the password are kept, deleted samples return', async () => {
    const plan = planDemoReadings(TODAY);
    await query(
      'UPDATE readings SET glucose_mg_dl = 101 WHERE user_id = $1 AND reading_date = $2 AND slot = 1',
      [DEMO_USER_ID, TODAY],
    );
    await query('DELETE FROM readings WHERE user_id = $1 AND reading_date = $2 AND slot = 4', [
      DEMO_USER_ID,
      addDays(TODAY, -1),
    ]);
    await query("UPDATE users SET password_hash = 'kept-hash' WHERE id = $1", [DEMO_USER_ID]);

    const result = await seedDemoData(
      testApp.db.pool,
      { ...account, password: 'a different password' },
      TODAY,
    );
    expect(result).toMatchObject({
      accountCreated: false,
      inserted: 1,
      preserved: plan.readings.length - 1,
    });
    expect(result.totalReadings).toBe(plan.readings.length);

    expect((await demoReadings(TODAY))[0]).toEqual({ slot: 1, glucose_mg_dl: 101 });
    expect((await demoReadings(addDays(TODAY, -1))).map((r) => r.slot)).toEqual([1, 2, 3, 4]);
    const [user] = await query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = $1',
      [DEMO_USER_ID],
    );
    expect(user!.password_hash).toBe('kept-hash');
    const [{ count }] = (await query<{ count: number }>(
      "SELECT count(*)::int AS count FROM users WHERE email = 'demo@example.com'",
    )) as [{ count: number }];
    expect(count).toBe(1);

    const again = await seedDemoData(testApp.db.pool, account, TODAY);
    expect(again).toMatchObject({
      accountCreated: false,
      inserted: 0,
      preserved: plan.readings.length,
    });
  });

  it('never touches other users', async () => {
    const [other] = await query<{ email: string; name: string }>(
      'SELECT email, name FROM users WHERE id = $1',
      [otherUserId],
    );
    expect(other).toEqual({ email: 'other@example.com', name: 'Other Patient' });
    expect(
      await query('SELECT glucose_mg_dl FROM readings WHERE user_id = $1', [otherUserId]),
    ).toEqual([{ glucose_mg_dl: 222 }]);
  });

  it('refuses to use an email that belongs to someone else, and changes nothing', async () => {
    const before = await query('SELECT id, password_hash FROM users WHERE email = $1', [
      'other@example.com',
    ]);
    await expect(
      seedDemoData(testApp.db.pool, { ...account, email: 'other@example.com' }, TODAY),
    ).rejects.toThrow(/other@example.com already exists and was not created by the seed script/);
    expect(
      await query('SELECT id, password_hash FROM users WHERE email = $1', ['other@example.com']),
    ).toEqual(before);
  });

  it('rolls everything back when a reading cannot be inserted', async () => {
    // A fresh database, with a trigger that makes the readings insert fail halfway.
    const other = await createTestApp();
    try {
      await other.db.pool.query(`
        CREATE FUNCTION fail_insert() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'simulated failure'; END $$ LANGUAGE plpgsql;
        CREATE TRIGGER fail_insert BEFORE INSERT ON readings FOR EACH ROW EXECUTE FUNCTION fail_insert();`);
      await expect(seedDemoData(other.db.pool, account, TODAY)).rejects.toThrow(
        'simulated failure',
      );
      const { rows } = await other.db.pool.query('SELECT count(*)::int AS n FROM users');
      expect(rows[0].n).toBe(0); // the demo user insert was rolled back too
      const { rows: idle } = await other.db.pool.query(
        "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND state = 'idle in transaction'",
      );
      expect(idle[0].n).toBe(0);
    } finally {
      await other.close();
    }
  });

  it('handles a month and year boundary (today is 1 January)', async () => {
    const other = await createTestApp();
    try {
      const result = await seedDemoData(other.db.pool, account, '2027-01-01');
      expect(result.startDate).toBe('2026-11-03');
      const { rows } = await other.db.pool.query(
        `SELECT count(*) FILTER (WHERE reading_date BETWEEN '2026-12-01' AND '2026-12-31')::int AS december,
                count(*) FILTER (WHERE reading_date > '2027-01-01')::int AS future
         FROM readings`,
      );
      expect(rows[0].december).toBeGreaterThan(100);
      expect(rows[0].future).toBe(0);
    } finally {
      await other.close();
    }
  });
});

describe('safety rules', () => {
  const local = 'postgresql://u:p@localhost:5432/sweety';

  it('allows local development without a flag, and anything else only with ALLOW_DEMO_SEED=true', () => {
    expect(() => assertSeedAllowed({ nodeEnv: 'development', databaseUrl: local })).not.toThrow();
    expect(() =>
      assertSeedAllowed({ nodeEnv: 'development', databaseUrl: 'postgresql://u:p@127.0.0.1/s' }),
    ).not.toThrow();
    for (const blocked of [
      { nodeEnv: 'production', databaseUrl: local }, // Docker runs production
      { nodeEnv: 'development', databaseUrl: 'postgresql://u:p@db.example.neon.tech/s' },
      { nodeEnv: 'development', databaseUrl: 'postgresql://u:p@db:5432/s' },
      { nodeEnv: 'test', databaseUrl: local },
      { nodeEnv: 'development', databaseUrl: 'not a url' },
      { nodeEnv: 'production', databaseUrl: local, allowDemoSeed: 'yes' },
    ]) {
      expect(() => assertSeedAllowed(blocked), JSON.stringify(blocked)).toThrow(DemoSeedError);
    }
    expect(() =>
      assertSeedAllowed({
        nodeEnv: 'production',
        databaseUrl: 'postgresql://u:p@db/s',
        allowDemoSeed: 'true',
      }),
    ).not.toThrow();
  });

  it('uses the documented defaults and validates overrides like a registration', () => {
    expect(demoAccountFromEnv({})).toEqual({
      name: 'Aarav Sharma',
      email: 'demo@example.com',
      password: 'SweetyDemo@123',
    });
    expect(
      demoAccountFromEnv({
        DEMO_EMAIL: '  Reviewer@Example.COM ',
        DEMO_NAME: 'Reviewer',
        DEMO_PASSWORD: 'long enough 1',
      }),
    ).toEqual({
      name: 'Reviewer',
      email: 'reviewer@example.com',
      password: 'long enough 1',
    });
    expect(() => demoAccountFromEnv({ DEMO_PASSWORD: 'short' })).toThrow(
      /Invalid demo account settings/,
    );
    expect(() => demoAccountFromEnv({ DEMO_EMAIL: 'not-an-email' })).toThrow(
      /Invalid demo account settings/,
    );
  });
});
