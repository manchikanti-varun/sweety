import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../helpers/testApp.js';

let testApp: Awaited<ReturnType<typeof createTestApp>>;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

afterEach(() => {
  vi.useRealTimers();
});

type Agent = ReturnType<typeof request.agent>;
interface Person {
  agent: Agent;
  id: string;
}

const SLOT_NUMBER = { FASTING: 1, AFTER_BREAKFAST: 2, AFTER_LUNCH: 3, AFTER_DINNER: 4 } as const;
type SlotCode = keyof typeof SLOT_NUMBER;

let userCounter = 0;
async function signUp(): Promise<Person> {
  const agent = request.agent(testApp.app);
  const res = await agent.post('/api/auth/register').send({
    name: 'Report Patient',
    email: `reports${++userCounter}@example.com`,
    password: 'correct horse battery',
  });
  expect(res.status).toBe(201);
  return { agent, id: res.body.data.user.id };
}

/** Inserts readings straight into the database: [date, slot, value]. */
async function seed(person: Person, rows: [string, SlotCode, number][]) {
  for (const [date, slot, value] of rows) {
    await testApp.db.pool.query(
      'INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl) VALUES ($1, $2, $3, $4)',
      [person.id, date, SLOT_NUMBER[slot], value],
    );
  }
}

async function report(person: Person, path: string) {
  const res = await person.agent.get(`/api/reports/${path}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.data;
}

const EMPTY = { highest: null, lowest: null, average: null, count: 0 };

/*
 * Hand-calculated dataset for Alice. Selected date: 2026-10-15.
 *
 *   2026-09-16  F 105                      (inside the 30 day trend window only)
 *   2026-09-30  F 200                      previous month
 *   2026-09-01  F 80, 2026-09-15 L 140     previous month
 *   2026-08-31  F 600                      outside every report
 *   2026-10-01  F 90
 *   2026-10-08  F 70
 *   2026-10-09  F 99, L 150
 *   2026-10-11  F 98, B 124, L 158         (10-10 and 10-12..14 have no readings)
 *   2026-10-15  D 130, F 110               (inserted out of slot order on purpose)
 *   2026-10-16  F 300                      after the selected date
 *
 * Previous month (Sep): 80, 105, 140, 200 -> count 4, high 200, low 80, avg 131.25 -> 131.3
 * Month to date (Oct 1-15): 90,70,99,150,98,124,158,110,130 = 1029 / 9 = 114.33 -> 114.3
 * Daily 10-11: 98,124,158 -> 126.67 -> 126.7
 * 30 day trend (09-16..10-15): 2 September + 9 October readings = 11
 */
const ALICE_DATA: [string, SlotCode, number][] = [
  ['2026-08-31', 'FASTING', 600],
  ['2026-09-01', 'FASTING', 80],
  ['2026-09-15', 'AFTER_LUNCH', 140],
  ['2026-09-16', 'FASTING', 105],
  ['2026-09-30', 'FASTING', 200],
  ['2026-10-01', 'FASTING', 90],
  ['2026-10-08', 'FASTING', 70],
  ['2026-10-09', 'FASTING', 99],
  ['2026-10-09', 'AFTER_LUNCH', 150],
  ['2026-10-11', 'AFTER_LUNCH', 158],
  ['2026-10-11', 'FASTING', 98],
  ['2026-10-11', 'AFTER_BREAKFAST', 124],
  ['2026-10-15', 'AFTER_DINNER', 130],
  ['2026-10-15', 'FASTING', 110],
  ['2026-10-16', 'FASTING', 300],
];

describe('reports for a representative dataset', () => {
  let alice: Person;
  let bob: Person;
  let nobody: Person;

  beforeAll(async () => {
    alice = await signUp();
    bob = await signUp();
    nobody = await signUp();
    await seed(alice, ALICE_DATA);
    // Bob has extreme readings in the same periods; none of them may reach Alice or the empty user.
    await seed(bob, [
      ['2026-10-11', 'FASTING', 500],
      ['2026-10-15', 'FASTING', 41],
      ['2026-09-10', 'FASTING', 600],
    ]);
  });

  it('daily report: metrics from the day’s readings, listed in slot order', async () => {
    const data = await report(alice, 'daily?date=2026-10-15');
    expect(data).toEqual({
      reportType: 'DAILY',
      selectedDate: '2026-10-15',
      startDate: '2026-10-15',
      endDate: '2026-10-15',
      summary: { highest: 130, lowest: 110, average: 120, count: 2 },
      readings: [
        { id: expect.any(String), date: '2026-10-15', timeSlot: 'FASTING', value: 110 },
        { id: expect.any(String), date: '2026-10-15', timeSlot: 'AFTER_DINNER', value: 130 },
      ],
    });

    const busy = await report(alice, 'daily?date=2026-10-11');
    expect(busy.summary).toEqual({ highest: 158, lowest: 98, average: 126.7, count: 3 });
    expect(busy.readings.map((r: { timeSlot: string }) => r.timeSlot)).toEqual([
      'FASTING',
      'AFTER_BREAKFAST',
      'AFTER_LUNCH',
    ]);
  });

  it('month-to-date: first of the month through the selected date, inclusive', async () => {
    const data = await report(alice, 'mtd?date=2026-10-15');
    expect(data).toEqual({
      reportType: 'MONTH_TO_DATE',
      selectedDate: '2026-10-15',
      startDate: '2026-10-01',
      endDate: '2026-10-15',
      summary: { highest: 158, lowest: 70, average: 114.3, count: 9 },
    });
    // 10-16 (300) and September are excluded: nothing above 158 or below 70 appears.
  });

  it('month-to-date on the 1st covers just that day, and an earlier date shrinks the range', async () => {
    const first = await report(alice, 'mtd?date=2026-10-01');
    expect(first).toMatchObject({
      startDate: '2026-10-01',
      endDate: '2026-10-01',
      summary: { highest: 90, lowest: 90, average: 90, count: 1 },
    });
    const earlier = await report(alice, 'mtd?date=2026-10-09');
    // 90, 70, 99, 150 = 409 / 4 = 102.25 -> 102.3
    expect(earlier.summary).toEqual({ highest: 150, lowest: 70, average: 102.3, count: 4 });
  });

  it('monthly report: the whole previous calendar month relative to the selected date', async () => {
    const data = await report(alice, 'monthly?date=2026-10-15');
    expect(data).toEqual({
      reportType: 'MONTHLY',
      selectedDate: '2026-10-15',
      startDate: '2026-09-01',
      endDate: '2026-09-30',
      summary: { highest: 200, lowest: 80, average: 131.3, count: 4 },
    });
    // Same answer for any day of October: it never depends on the day within the month.
    const lastDay = await report(alice, 'monthly?date=2026-10-31');
    expect(lastDay.summary).toEqual(data.summary);
    // A historical selection uses its own previous month, not the system date.
    const historical = await report(alice, 'monthly?date=2026-09-20');
    expect(historical).toMatchObject({ startDate: '2026-08-01', endDate: '2026-08-31' });
    expect(historical.summary).toEqual({ highest: 600, lowest: 600, average: 600, count: 1 });
  });

  it('returns empty reports with null metrics, never zeros, and ignores other users’ data', async () => {
    for (const path of [
      'daily?date=2026-10-15',
      'mtd?date=2026-10-15',
      'monthly?date=2026-10-15',
    ]) {
      const data = await report(nobody, path);
      expect(data.summary, path).toEqual(EMPTY);
    }
    expect((await report(nobody, 'daily?date=2026-10-15')).readings).toEqual([]);
    // A day Alice never recorded.
    expect((await report(alice, 'daily?date=2026-10-14')).summary).toEqual(EMPTY);
  });

  it('keeps users isolated: each sees only their own numbers', async () => {
    expect((await report(bob, 'daily?date=2026-10-15')).summary).toEqual({
      highest: 41,
      lowest: 41,
      average: 41,
      count: 1,
    });
    expect((await report(bob, 'monthly?date=2026-10-15')).summary.count).toBe(1);
    expect((await report(alice, 'daily?date=2026-10-15')).summary.count).toBe(2);

    const trends = await report(nobody, 'trends?date=2026-10-15&period=30d');
    expect(trends.points.every((p: { count: number }) => p.count === 0)).toBe(true);
  });

  it('trends 7d: every date present, ascending, with null metrics on missing days', async () => {
    const data = await report(alice, 'trends?date=2026-10-15&period=7d');
    expect(data.period).toBe('7d');
    expect(data.startDate).toBe('2026-10-09');
    expect(data.endDate).toBe('2026-10-15');
    expect(data.points).toEqual([
      { date: '2026-10-09', average: 124.5, highest: 150, lowest: 99, count: 2 },
      { date: '2026-10-10', ...EMPTY },
      { date: '2026-10-11', average: 126.7, highest: 158, lowest: 98, count: 3 },
      { date: '2026-10-12', ...EMPTY },
      { date: '2026-10-13', ...EMPTY },
      { date: '2026-10-14', ...EMPTY },
      { date: '2026-10-15', average: 120, highest: 130, lowest: 110, count: 2 },
    ]);
  });

  it('trends 30d and mtd: exact day counts across a month boundary', async () => {
    const thirty = await report(alice, 'trends?date=2026-10-15&period=30d');
    expect(thirty.startDate).toBe('2026-09-16');
    expect(thirty.points).toHaveLength(30);
    expect(thirty.points[0]).toEqual({
      date: '2026-09-16',
      average: 105,
      highest: 105,
      lowest: 105,
      count: 1,
    });
    expect(thirty.points[14]).toMatchObject({ date: '2026-09-30', count: 1, highest: 200 });
    expect(thirty.points[29].date).toBe('2026-10-15');
    expect(thirty.points.reduce((n: number, p: { count: number }) => n + p.count, 0)).toBe(11);

    const mtd = await report(alice, 'trends?date=2026-10-15&period=mtd');
    expect(mtd.startDate).toBe('2026-10-01');
    expect(mtd.points).toHaveLength(15);
    expect(mtd.points.at(-1).date).toBe('2026-10-15');
  });

  it('trends default to the 7d period', async () => {
    const data = await report(alice, 'trends?date=2026-10-15');
    expect(data.period).toBe('7d');
    expect(data.points).toHaveLength(7);
  });
});

describe('calendar edge cases', () => {
  it('january reports December of the previous year, including both boundary days', async () => {
    const user = await signUp();
    await seed(user, [
      ['2025-11-30', 'FASTING', 300],
      ['2025-12-01', 'FASTING', 100],
      ['2025-12-31', 'AFTER_DINNER', 140],
      ['2026-01-01', 'FASTING', 500],
    ]);
    const data = await report(user, 'monthly?date=2026-01-20');
    expect(data).toMatchObject({ startDate: '2025-12-01', endDate: '2025-12-31' });
    expect(data.summary).toEqual({ highest: 140, lowest: 100, average: 120, count: 2 });
  });

  it.each([
    ['2024-03-10', '2024-02-29', '2024-03-01'],
    ['2025-03-10', '2025-02-28', '2025-03-01'],
  ])('february before %s ends on %s and excludes %s', async (selected, lastDay, firstOfMarch) => {
    const user = await signUp();
    await seed(user, [
      [lastDay, 'FASTING', 120],
      [firstOfMarch, 'FASTING', 400],
    ]);
    const data = await report(user, `monthly?date=${selected}`);
    expect(data.endDate).toBe(lastDay);
    expect(data.summary).toEqual({ highest: 120, lowest: 120, average: 120, count: 1 });
  });

  it('a seven day trend crosses a year boundary in order', async () => {
    const user = await signUp();
    await seed(user, [['2025-12-31', 'FASTING', 110]]);
    const data = await report(user, 'trends?date=2026-01-03&period=7d');
    expect(data.points.map((p: { date: string }) => p.date)).toEqual([
      '2025-12-28',
      '2025-12-29',
      '2025-12-30',
      '2025-12-31',
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
    ]);
    expect(data.points[3]).toMatchObject({ date: '2025-12-31', count: 1, average: 110 });
  });

  it('uses the application timezone to decide today when no date is given', async () => {
    const user = await signUp();
    // 20:30 UTC on 15 Oct is 02:00 on 16 Oct in Asia/Kolkata.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-15T20:30:00Z'));
    expect((await report(user, 'daily')).selectedDate).toBe('2026-10-16');
    expect((await report(user, 'trends')).endDate).toBe('2026-10-16');
    expect((await report(user, 'daily?date=2026-10-16')).selectedDate).toBe('2026-10-16');

    vi.setSystemTime(new Date('2026-10-15T18:00:00Z'));
    expect((await report(user, 'mtd')).endDate).toBe('2026-10-15');
    expect((await user.agent.get('/api/reports/daily?date=2026-10-16')).status).toBe(400);
  });
});

describe('calculation rules', () => {
  it('averages individual readings, not daily averages', async () => {
    const user = await signUp();
    await seed(user, [
      ['2026-05-02', 'FASTING', 100],
      ['2026-05-02', 'AFTER_BREAKFAST', 120],
      ['2026-05-02', 'AFTER_LUNCH', 140],
      ['2026-05-02', 'AFTER_DINNER', 160],
      ['2026-05-03', 'FASTING', 200],
    ]);
    // Daily averages 130 and 200 would give 165.0.
    const data = await report(user, 'mtd?date=2026-05-03');
    expect(data.summary).toEqual({ highest: 200, lowest: 100, average: 144, count: 5 });
  });

  it('rounds only the final average, exactly (100.05 becomes 100.1)', async () => {
    const user = await signUp();
    const rows: [string, SlotCode, number][] = Array.from({ length: 20 }, (_, i) => [
      `2026-03-${String(i + 1).padStart(2, '0')}`,
      'FASTING',
      i === 0 ? 101 : 100,
    ]);
    await seed(user, rows);
    // Sum 2001 / 20 readings = 100.05. Float math would give 100.0.
    const data = await report(user, 'mtd?date=2026-03-31');
    expect(data.summary).toEqual({ highest: 101, lowest: 100, average: 100.1, count: 20 });
    expect(typeof data.summary.average).toBe('number');
  });

  it('a single reading has equal highest, lowest and average', async () => {
    const user = await signUp();
    await seed(user, [['2026-06-10', 'AFTER_LUNCH', 177]]);
    const data = await report(user, 'daily?date=2026-06-10');
    expect(data.summary).toEqual({ highest: 177, lowest: 177, average: 177, count: 1 });
  });
});

describe('daily summary matches PostgreSQL aggregation', () => {
  // The daily report calculates its summary from the returned rows; the month
  // reports use SQL ROUND(AVG(...), 1). On the 1st of a month both cover the same
  // single day, so they must agree, including averages that end in exactly .x5.
  it.each([
    [[100, 100, 100, 101]], // 100.25 -> 100.3 (half up, not down or to even)
    [[100, 101]], // 100.5
    [[99, 100, 100]], // 99.666 -> 99.7
    [[40, 600, 41, 599]], // 320.0
    [[123, 124, 124, 124]], // 123.75 -> 123.8
    [[200]],
  ])('for readings %j', async (values) => {
    const user = await signUp();
    const date = '2026-07-01';
    const slots: SlotCode[] = ['FASTING', 'AFTER_BREAKFAST', 'AFTER_LUNCH', 'AFTER_DINNER'];
    await seed(
      user,
      values.map((value, index) => [date, slots[index]!, value] as [string, SlotCode, number]),
    );

    const daily = await report(user, `daily?date=${date}`);
    const sql = await report(user, `mtd?date=${date}`);
    expect(daily.summary).toEqual(sql.summary);
    expect(daily.readings).toHaveLength(values.length);
  });
});

describe('reports follow reading changes immediately', () => {
  it('reflects an edit and a delete made through the readings API', async () => {
    const user = await signUp();
    const date = '2026-02-10';
    const created = [];
    for (const [timeSlot, value] of [
      ['FASTING', 100],
      ['AFTER_LUNCH', 200],
    ] as const) {
      const res = await user.agent.post('/api/readings').send({ date, timeSlot, value });
      created.push(res.body.data.reading);
    }
    expect((await report(user, `daily?date=${date}`)).summary).toEqual({
      highest: 200,
      lowest: 100,
      average: 150,
      count: 2,
    });

    await user.agent
      .put(`/api/readings/${created[1].id}`)
      .send({ date, timeSlot: 'AFTER_LUNCH', value: 300 })
      .expect(200);
    const edited = await report(user, `daily?date=${date}`);
    expect(edited.summary).toEqual({ highest: 300, lowest: 100, average: 200, count: 2 });
    expect((await report(user, 'mtd?date=2026-02-28')).summary.highest).toBe(300);
    expect((await report(user, 'trends?date=2026-02-10&period=7d')).points[6].average).toBe(200);

    await user.agent.delete(`/api/readings/${created[0].id}`).expect(200);
    const afterDelete = await report(user, `daily?date=${date}`);
    expect(afterDelete.summary).toEqual({ highest: 300, lowest: 300, average: 300, count: 1 });
    expect(afterDelete.readings).toHaveLength(1);

    await user.agent.delete(`/api/readings/${created[1].id}`).expect(200);
    expect((await report(user, `daily?date=${date}`)).summary).toEqual(EMPTY);
    expect((await report(user, 'mtd?date=2026-02-28')).summary).toEqual(EMPTY);
  });
});

describe('request rules', () => {
  const PATHS = ['daily', 'mtd', 'monthly', 'trends'];

  it.each(PATHS)(
    'GET /api/reports/%s requires authentication and is never cached',
    async (path) => {
      const anonymous = await request(testApp.app).get(`/api/reports/${path}`);
      expect(anonymous.status).toBe(401);

      const user = await signUp();
      const res = await user.agent.get(`/api/reports/${path}`);
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
    },
  );

  it.each(PATHS)(
    'GET /api/reports/%s rejects bad dates and unexpected parameters',
    async (path) => {
      const user = await signUp();
      for (const query of [
        'date=2026-02-30',
        'date=2026-13-01',
        'date=15-10-2026',
        'date=2026-10-15T00:00:00Z',
        'date=yesterday',
        'date=',
        'date=2026-10-15&date=2026-10-14',
        'date=2600-01-01',
        `userId=${user.id}`,
      ]) {
        const res = await user.agent.get(`/api/reports/${path}?${query}`);
        expect(res.status, query).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }
      const future = await user.agent.get(`/api/reports/${path}?date=2600-01-01`);
      expect(future.body.error.details.issues[0].message).toBe('Date cannot be in the future.');
    },
  );

  it.each(['14d', '7D', '', 'week', '7d&period=30d'])(
    'rejects trend period "%s"',
    async (period) => {
      const user = await signUp();
      const res = await user.agent.get(`/api/reports/trends?period=${period}`);
      expect(res.status).toBe(400);
    },
  );

  it('ignores a user id in headers: the signed-in user’s own data is returned', async () => {
    const alice = await signUp();
    const mallory = await signUp();
    await seed(alice, [['2026-04-10', 'FASTING', 222]]);
    const res = await mallory.agent
      .get('/api/reports/daily?date=2026-04-10')
      .set('X-User-Id', alice.id);
    expect(res.body.data.summary).toEqual(EMPTY);
  });
});
