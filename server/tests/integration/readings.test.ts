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
interface ReadingJson {
  id: string;
  date: string;
  timeSlot: string;
  value: number;
}
interface Person {
  agent: Agent;
  id: string;
}

let userCounter = 0;
async function signUp(): Promise<Person> {
  const agent = request.agent(testApp.app);
  const res = await agent.post('/api/auth/register').send({
    name: 'Test Patient',
    email: `patient${++userCounter}@example.com`,
    password: 'correct horse battery',
  });
  expect(res.status).toBe(201);
  return { agent, id: res.body.data.user.id };
}

/** A fresh calendar day per call keeps tests independent inside the shared database. */
let dayCounter = 0;
const newDate = () =>
  new Date(Date.UTC(2000, 0, 1) + dayCounter++ * 86_400_000).toISOString().slice(0, 10);

const reading = (overrides: Record<string, unknown> = {}) => ({
  date: '2025-03-10',
  timeSlot: 'AFTER_LUNCH',
  value: 145,
  ...overrides,
});

const SLOTS = ['FASTING', 'AFTER_BREAKFAST', 'AFTER_LUNCH', 'AFTER_DINNER'] as const;

async function add(person: Person, body: Record<string, unknown>) {
  const res = await person.agent.post('/api/readings').send(body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.data.reading as ReadingJson;
}

async function fillDay(person: Person, date: string) {
  for (const timeSlot of SLOTS) await add(person, reading({ date, timeSlot, value: 100 }));
}

const errorOf = (res: request.Response) =>
  res.body.error as {
    code: string;
    message: string;
    details?: { issues: { path: string; message: string }[] };
  };

describe('authentication', () => {
  it.each([
    ['post', '/api/readings'],
    ['get', '/api/readings'],
    ['get', '/api/readings/6de80b93-8352-41f1-9607-fdf721fd765a'],
    ['put', '/api/readings/6de80b93-8352-41f1-9607-fdf721fd765a'],
    ['delete', '/api/readings/6de80b93-8352-41f1-9607-fdf721fd765a'],
  ] as const)('%s %s requires a signed-in user', async (method, path) => {
    const res = await request(testApp.app)[method](path).send(reading());
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects state-changing requests from an untrusted origin', async () => {
    const user = await signUp();
    const res = await user.agent
      .post('/api/readings')
      .set('Origin', 'https://evil.example')
      .send(reading({ date: newDate() }));
    expect(res.status).toBe(403);
  });
});

describe('POST /api/readings', () => {
  it('creates a reading and returns the public contract only', async () => {
    const user = await signUp();
    const date = newDate();
    const res = await user.agent.post('/api/readings').send(reading({ date }));

    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      success: true,
      message: 'Reading added successfully.',
      data: {
        reading: {
          id: expect.stringMatching(/^[0-9a-f-]{36}$/),
          date,
          timeSlot: 'AFTER_LUNCH',
          value: 145,
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      },
    });

    const { rows } = await testApp.db.pool.query(
      'SELECT user_id, slot, glucose_mg_dl FROM readings WHERE id = $1',
      [res.body.data.reading.id],
    );
    expect(rows[0]).toEqual({ user_id: user.id, slot: 3, glucose_mg_dl: 145 });
  });

  it.each([40, 41, 599, 600])('accepts glucose value %i', async (value) => {
    const user = await signUp();
    const res = await user.agent.post('/api/readings').send(reading({ date: newDate(), value }));
    expect(res.status).toBe(201);
    expect(res.body.data.reading.value).toBe(value);
  });

  const RANGE = 'Value must be a whole number between 40 and 600 mg/dl.';
  it.each([
    ['missing', undefined, 'Please enter a glucose value.'],
    ['null', null, 'Please enter a glucose value.'],
    ['empty string', '', 'Please enter a glucose value.'],
    ['39', 39, RANGE],
    ['601', 601, RANGE],
    ['0', 0, RANGE],
    ['negative', -50, RANGE],
    ['decimal', 145.5, RANGE],
    ['decimal that looks whole', 100.0000001, RANGE],
    ['numeric string', '145', RANGE],
    ['boolean', true, RANGE],
    ['array', [145], RANGE],
    ['object', { value: 145 }, RANGE],
  ])('rejects glucose value: %s', async (_label, value, message) => {
    const user = await signUp();
    const date = newDate();
    const res = await user.agent.post('/api/readings').send(reading({ date, value }));

    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('VALIDATION_ERROR');
    expect(errorOf(res).details!.issues).toEqual([{ path: 'value', message }]);
    const { rows } = await testApp.db.pool.query('SELECT 1 FROM readings WHERE user_id = $1', [
      user.id,
    ]);
    expect(rows).toHaveLength(0);
  });

  it.each([
    ['unknown identifier', 'BEDTIME'],
    ['lower case', 'fasting'],
    ['numeric slot', 3],
    ['numeric string', '3'],
    ['null', null],
    ['missing', undefined],
  ])('rejects time slot: %s', async (_label, timeSlot) => {
    const user = await signUp();
    const res = await user.agent.post('/api/readings').send(reading({ date: newDate(), timeSlot }));
    expect(res.status).toBe(400);
    expect(errorOf(res).details!.issues[0]?.path).toBe('timeSlot');
  });

  it.each([
    '2026-02-30',
    '2026-13-01',
    '2026-00-10',
    '2025-02-29',
    '15-10-2026',
    '2026-10-15T12:00:00Z',
    '2026-1-5',
    ' 2025-03-10',
    '',
    '0000-01-01',
    20250310,
    null,
  ])('rejects invalid date %j', async (date) => {
    const user = await signUp();
    const res = await user.agent.post('/api/readings').send(reading({ date }));
    expect(res.status).toBe(400);
    expect(errorOf(res).details!.issues).toEqual([
      { path: 'date', message: 'Enter a valid date in YYYY-MM-DD format.' },
    ]);
  });

  it('requires a date', async () => {
    const user = await signUp();
    const res = await user.agent.post('/api/readings').send({ timeSlot: 'FASTING', value: 100 });
    expect(errorOf(res).details!.issues).toEqual([{ path: 'date', message: 'Date is required.' }]);
  });

  it('accepts leap days and historical dates', async () => {
    const user = await signUp();
    await add(user, reading({ date: '2024-02-29', timeSlot: 'FASTING' }));
    await add(user, reading({ date: '1990-07-01', timeSlot: 'FASTING' }));
  });

  it('rejects a future date with the required message', async () => {
    const user = await signUp();
    const res = await user.agent.post('/api/readings').send(reading({ date: '2999-01-01' }));
    expect(res.status).toBe(400);
    expect(errorOf(res).details!.issues).toEqual([
      { path: 'date', message: 'Date cannot be in the future.' },
    ]);
  });

  it('decides "today" in the application timezone (Asia/Kolkata), not UTC', async () => {
    const user = await signUp();
    // 20:30 UTC on 15 Oct is 02:00 on 16 Oct in India.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-15T20:30:00Z'));

    const today = await user.agent.post('/api/readings').send(reading({ date: '2026-10-16' }));
    const tomorrow = await user.agent.post('/api/readings').send(reading({ date: '2026-10-17' }));
    expect(today.status).toBe(201);
    expect(tomorrow.status).toBe(400);

    // 18:00 UTC on 15 Oct is still 23:30 on 15 Oct in India.
    vi.setSystemTime(new Date('2026-10-15T18:00:00Z'));
    const stillYesterday = await user.agent
      .post('/api/readings')
      .send(reading({ date: '2026-10-16', timeSlot: 'FASTING' }));
    expect(stillYesterday.status).toBe(400);
  });

  it.each(['userId', 'user_id', 'id', 'createdAt', 'updatedAt', 'notes'])(
    'rejects the unexpected field %s',
    async (field) => {
      const user = await signUp();
      const res = await user.agent
        .post('/api/readings')
        .send(reading({ date: newDate(), [field]: 'anything' }));
      expect(res.status).toBe(400);
      expect(errorOf(res).code).toBe('VALIDATION_ERROR');
    },
  );

  it('rejects a duplicate slot with the required message and code', async () => {
    const user = await signUp();
    const date = newDate();
    await add(user, reading({ date, timeSlot: 'AFTER_LUNCH' }));
    const res = await user.agent
      .post('/api/readings')
      .send(reading({ date, timeSlot: 'AFTER_LUNCH' }));

    expect(res.status).toBe(409);
    expect(errorOf(res)).toEqual({
      code: 'READING_SLOT_EXISTS',
      message: 'You already have an After lunch reading for this date.',
    });
  });

  it('uses "a" or "an" to suit the slot name', async () => {
    const user = await signUp();
    const date = newDate();
    await add(user, reading({ date, timeSlot: 'FASTING' }));
    const res = await user.agent.post('/api/readings').send(reading({ date, timeSlot: 'FASTING' }));
    expect(errorOf(res).message).toBe(
      'You already have a Morning (fasting) reading for this date.',
    );
  });

  it('accepts four readings in a day and rejects a fifth with the daily limit message', async () => {
    const user = await signUp();
    const date = newDate();
    await fillDay(user, date);

    for (const timeSlot of SLOTS) {
      const res = await user.agent.post('/api/readings').send(reading({ date, timeSlot }));
      expect(res.status).toBe(409);
      expect(errorOf(res)).toEqual({
        code: 'DAILY_LIMIT_REACHED',
        message: 'You can add only 4 readings per day.',
      });
    }
    const { rows } = await testApp.db.pool.query(
      'SELECT count(*)::int AS n FROM readings WHERE user_id = $1 AND reading_date = $2',
      [user.id, date],
    );
    expect(rows[0].n).toBe(4);
  });

  it('creates exactly one reading when the same request is sent many times at once', async () => {
    const user = await signUp();
    const body = reading({ date: newDate(), timeSlot: 'AFTER_DINNER' });
    const results = await Promise.all(
      Array.from({ length: 10 }, () => user.agent.post('/api/readings').send(body)),
    );

    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    const failures = results.filter((r) => r.status !== 201);
    expect(failures.every((r) => r.status === 409)).toBe(true);
    expect(failures.every((r) => errorOf(r).code === 'READING_SLOT_EXISTS')).toBe(true);
    expect(JSON.stringify(failures.map((r) => r.body))).not.toMatch(/constraint|violates|SQL/i);

    const { rows } = await testApp.db.pool.query(
      'SELECT count(*)::int AS n FROM readings WHERE user_id = $1',
      [user.id],
    );
    expect(rows[0].n).toBe(1);
  });

  it('lets four different slots be created simultaneously', async () => {
    const user = await signUp();
    const date = newDate();
    const results = await Promise.all(
      SLOTS.map((timeSlot) => user.agent.post('/api/readings').send(reading({ date, timeSlot }))),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
  });
});

describe('GET /api/readings', () => {
  it('returns an empty list with accurate pagination for a new user', async () => {
    const user = await signUp();
    const res = await user.agent.get('/api/readings');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      success: true,
      data: {
        readings: [],
        pagination: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      },
    });
  });

  describe('with seeded history', () => {
    let owner: Person;
    let stranger: Person;
    // Six days x slots 1..3, plus one extra fasting reading on a seventh day = 19 rows.
    const days = [
      '2025-01-01',
      '2025-01-02',
      '2025-01-03',
      '2025-01-04',
      '2025-01-05',
      '2025-01-06',
    ];

    beforeAll(async () => {
      owner = await signUp();
      stranger = await signUp();
      for (const date of days) {
        for (const slot of [3, 1, 2]) {
          await testApp.db.pool.query(
            'INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl) VALUES ($1, $2, $3, $4)',
            [owner.id, date, slot, 100 + slot],
          );
        }
      }
      await testApp.db.pool.query(
        "INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl) VALUES ($1, '2025-01-07', 1, 90)",
        [owner.id],
      );
      await add(stranger, reading({ date: '2025-01-03', timeSlot: 'FASTING', value: 555 }));
    });

    const list = async (query = '', person = owner) => {
      const res = await person.agent.get(`/api/readings${query}`);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      return res.body.data as { readings: ReadingJson[]; pagination: Record<string, unknown> };
    };

    it('orders newest date first and slots chronologically within a date', async () => {
      const { readings } = await list('?limit=100');
      expect(readings).toHaveLength(19);
      expect(readings.slice(0, 4).map((r) => [r.date, r.timeSlot])).toEqual([
        ['2025-01-07', 'FASTING'],
        ['2025-01-06', 'FASTING'],
        ['2025-01-06', 'AFTER_BREAKFAST'],
        ['2025-01-06', 'AFTER_LUNCH'],
      ]);
      const keys = readings.map(
        (r) => `${r.date}|${SLOTS.indexOf(r.timeSlot as (typeof SLOTS)[number])}`,
      );
      const expected = [...keys].sort((a, b) => {
        const [dateA, slotA] = a.split('|');
        const [dateB, slotB] = b.split('|');
        return dateA === dateB ? Number(slotA) - Number(slotB) : dateB!.localeCompare(dateA!);
      });
      expect(keys).toEqual(expected);
    });

    it('paginates with page and limit, and reports totals', async () => {
      const first = await list('?page=1&limit=8');
      const second = await list('?page=2&limit=8');
      const third = await list('?page=3&limit=8');
      expect(first.pagination).toEqual({
        page: 1,
        limit: 8,
        total: 19,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: false,
      });
      expect(second.pagination).toMatchObject({
        page: 2,
        hasNextPage: true,
        hasPreviousPage: true,
      });
      expect(third.pagination).toMatchObject({
        page: 3,
        hasNextPage: false,
        hasPreviousPage: true,
      });
      expect([first, second, third].map((p) => p.readings.length)).toEqual([8, 8, 3]);

      const ids = [...first.readings, ...second.readings, ...third.readings].map((r) => r.id);
      expect(new Set(ids).size).toBe(19);
    });

    it('uses defaults of page 1 and limit 20', async () => {
      const { readings, pagination } = await list();
      expect(readings).toHaveLength(19);
      expect(pagination).toMatchObject({ page: 1, limit: 20, total: 19, totalPages: 1 });
    });

    it('returns an empty page, not an error, beyond the last page', async () => {
      const { readings, pagination } = await list('?page=9&limit=8');
      expect(readings).toEqual([]);
      expect(pagination).toMatchObject({
        total: 19,
        totalPages: 3,
        hasNextPage: false,
        hasPreviousPage: true,
      });
    });

    it('filters by exact date (inclusive of every slot that day)', async () => {
      const { readings, pagination } = await list('?date=2025-01-03');
      expect(readings.map((r) => r.timeSlot)).toEqual([
        'FASTING',
        'AFTER_BREAKFAST',
        'AFTER_LUNCH',
      ]);
      expect(readings.every((r) => r.date === '2025-01-03')).toBe(true);
      expect(pagination.total).toBe(3);
    });

    it('filters by an inclusive date range', async () => {
      const { readings, pagination } = await list('?startDate=2025-01-02&endDate=2025-01-04');
      expect(pagination.total).toBe(9);
      expect(new Set(readings.map((r) => r.date))).toEqual(
        new Set(['2025-01-02', '2025-01-03', '2025-01-04']),
      );
      expect((await list('?startDate=2025-01-06')).pagination.total).toBe(4);
      expect((await list('?endDate=2025-01-01')).pagination.total).toBe(3);
    });

    it('filters by time slot and combines it with dates and pagination', async () => {
      const lunch = await list('?timeSlot=AFTER_LUNCH');
      expect(lunch.pagination.total).toBe(6);
      expect(lunch.readings.every((r) => r.timeSlot === 'AFTER_LUNCH')).toBe(true);

      const combined = await list('?timeSlot=FASTING&startDate=2025-01-05&endDate=2025-01-07');
      expect(combined.readings.map((r) => r.date)).toEqual([
        '2025-01-07',
        '2025-01-06',
        '2025-01-05',
      ]);

      const paged = await list('?timeSlot=AFTER_LUNCH&page=2&limit=4');
      expect(paged.readings).toHaveLength(2);
      expect(paged.pagination).toMatchObject({ total: 6, totalPages: 2, hasNextPage: false });

      expect((await list('?date=2025-01-03&timeSlot=AFTER_DINNER')).readings).toEqual([]);
    });

    it('totals only the signed-in user’s readings and never leaks another user’s data', async () => {
      const mine = await list('?date=2025-01-03&limit=100');
      expect(mine.pagination.total).toBe(3);
      expect(JSON.stringify(mine)).not.toContain('555');

      const theirs = await list('', stranger);
      expect(theirs.pagination.total).toBe(1);
      expect(theirs.readings[0]?.value).toBe(555);
    });

    it('ignores client-supplied identity in the query by rejecting it', async () => {
      const res = await owner.agent.get(`/api/readings?userId=${stranger.id}`);
      expect(res.status).toBe(400);
    });

    it.each([
      'page=0',
      'page=-1',
      'page=abc',
      'page=1.5',
      'page=1e2',
      'page=01',
      'page=',
      'page=1&page=2',
      'page=99999999999999999999',
      'limit=0',
      'limit=101',
      'limit=-5',
      'limit=ten',
      'limit=2.5',
      'date=2025-02-30',
      'date=15-01-2025',
      'startDate=2025-13-01',
      'endDate=yesterday',
      'timeSlot=BREAKFAST',
      'timeSlot=2',
      'startDate=2025-01-05&endDate=2025-01-01',
      'date=2025-01-03&startDate=2025-01-01',
      'date=2025-01-03&endDate=2025-01-05',
      'unknown=1',
    ])('rejects invalid query "%s"', async (query) => {
      const res = await owner.agent.get(`/api/readings?${query}`);
      expect(res.status).toBe(400);
      expect(errorOf(res).code).toBe('VALIDATION_ERROR');
    });

    it('accepts the maximum limit of 100', async () => {
      expect((await list('?limit=100')).pagination.limit).toBe(100);
    });
  });
});

describe('GET /api/readings/:id', () => {
  it('returns the user’s own reading', async () => {
    const user = await signUp();
    const created = await add(user, reading({ date: newDate() }));
    const res = await user.agent.get(`/api/readings/${created.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.reading).toMatchObject(created);
  });

  it('answers a missing id and another user’s id identically', async () => {
    const alice = await signUp();
    const bob = await signUp();
    const aliceReading = await add(alice, reading({ date: newDate() }));

    const someoneElses = await bob.agent.get(`/api/readings/${aliceReading.id}`);
    const missing = await bob.agent.get('/api/readings/6de80b93-8352-41f1-9607-fdf721fd765a');
    for (const res of [someoneElses, missing]) {
      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        success: false,
        error: { code: 'READING_NOT_FOUND', message: 'Reading not found.' },
      });
    }
  });

  it.each(['abc', '123', 'not-a-uuid', '6de80b93-8352-41f1-9607-fdf721fd765z'])(
    'rejects malformed id %s',
    async (id) => {
      const user = await signUp();
      const res = await user.agent.get(`/api/readings/${id}`);
      expect(res.status).toBe(400);
      expect(errorOf(res).details!.issues[0]?.path).toBe('id');
    },
  );
});

describe('PUT /api/readings/:id', () => {
  it('changes only the glucose value while keeping date and slot', async () => {
    const user = await signUp();
    const date = newDate();
    const created = await add(user, reading({ date, value: 145 }));
    const before = await testApp.db.pool.query(
      'SELECT created_at, updated_at FROM readings WHERE id = $1',
      [created.id],
    );
    await testApp.db.pool.query('SELECT pg_sleep(0.05)');

    const res = await user.agent
      .put(`/api/readings/${created.id}`)
      .send(reading({ date, value: 138 }));
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Reading updated successfully.');
    expect(res.body.data.reading).toMatchObject({
      id: created.id,
      date,
      timeSlot: 'AFTER_LUNCH',
      value: 138,
    });

    const after = await testApp.db.pool.query(
      'SELECT created_at, updated_at FROM readings WHERE id = $1',
      [created.id],
    );
    expect(after.rows[0].created_at).toEqual(before.rows[0].created_at);
    expect(after.rows[0].updated_at.getTime()).toBeGreaterThan(before.rows[0].updated_at.getTime());
    expect(res.body.data.reading.createdAt).toBe(before.rows[0].created_at.toISOString());
  });

  it('allows keeping the same slot on a day that already has four readings', async () => {
    const user = await signUp();
    const date = newDate();
    await fillDay(user, date);
    const { readings } = (await user.agent.get(`/api/readings?date=${date}`)).body.data;
    const lunch = readings.find((r: ReadingJson) => r.timeSlot === 'AFTER_LUNCH');

    const res = await user.agent
      .put(`/api/readings/${lunch.id}`)
      .send(reading({ date, timeSlot: 'AFTER_LUNCH', value: 222 }));
    expect(res.status).toBe(200);
    expect(res.body.data.reading.value).toBe(222);
  });

  it('moves to an available slot and frees the old one', async () => {
    const user = await signUp();
    const date = newDate();
    const created = await add(user, reading({ date, timeSlot: 'FASTING' }));

    const res = await user.agent
      .put(`/api/readings/${created.id}`)
      .send(reading({ date, timeSlot: 'AFTER_DINNER' }));
    expect(res.status).toBe(200);
    expect(res.body.data.reading.timeSlot).toBe('AFTER_DINNER');
    await add(user, reading({ date, timeSlot: 'FASTING' }));
  });

  it('rejects moving into an occupied slot and leaves the reading unchanged', async () => {
    const user = await signUp();
    const date = newDate();
    const fasting = await add(user, reading({ date, timeSlot: 'FASTING', value: 90 }));
    await add(user, reading({ date, timeSlot: 'AFTER_LUNCH' }));

    const res = await user.agent
      .put(`/api/readings/${fasting.id}`)
      .send(reading({ date, timeSlot: 'AFTER_LUNCH', value: 91 }));
    expect(res.status).toBe(409);
    expect(errorOf(res)).toEqual({
      code: 'READING_SLOT_EXISTS',
      message: 'You already have an After lunch reading for this date.',
    });

    const unchanged = (await user.agent.get(`/api/readings/${fasting.id}`)).body.data.reading;
    expect(unchanged).toMatchObject({ timeSlot: 'FASTING', value: 90 });
  });

  it('moves a reading to another date, and rejects a date that is already full', async () => {
    const user = await signUp();
    const from = newDate();
    const free = newDate();
    const full = newDate();
    const moving = await add(user, reading({ date: from, timeSlot: 'AFTER_BREAKFAST' }));
    await fillDay(user, full);

    const toFree = await user.agent
      .put(`/api/readings/${moving.id}`)
      .send(reading({ date: free, timeSlot: 'AFTER_BREAKFAST' }));
    expect(toFree.status).toBe(200);
    expect(toFree.body.data.reading.date).toBe(free);
    expect((await user.agent.get(`/api/readings?date=${from}`)).body.data.readings).toEqual([]);

    const toFull = await user.agent
      .put(`/api/readings/${moving.id}`)
      .send(reading({ date: full, timeSlot: 'AFTER_BREAKFAST' }));
    expect(toFull.status).toBe(409);
    expect(errorOf(toFull)).toEqual({
      code: 'DAILY_LIMIT_REACHED',
      message: 'You can add only 4 readings per day.',
    });
  });

  it('rejects a future date and invalid values like creation does', async () => {
    const user = await signUp();
    const created = await add(user, reading({ date: newDate() }));
    const future = await user.agent
      .put(`/api/readings/${created.id}`)
      .send(reading({ date: '2999-01-01' }));
    expect(future.status).toBe(400);
    expect(errorOf(future).details!.issues[0]?.message).toBe('Date cannot be in the future.');

    for (const value of [39, 601, 99.5, '120', undefined]) {
      const res = await user.agent
        .put(`/api/readings/${created.id}`)
        .send(reading({ date: created.date, value }));
      expect(res.status).toBe(400);
    }
  });

  it('requires the complete payload and rejects ownership fields', async () => {
    const user = await signUp();
    const created = await add(user, reading({ date: newDate() }));
    expect((await user.agent.put(`/api/readings/${created.id}`).send({ value: 120 })).status).toBe(
      400,
    );
    const withOwner = await user.agent
      .put(`/api/readings/${created.id}`)
      .send(reading({ date: created.date, userId: 'x' }));
    expect(withOwner.status).toBe(400);
  });

  it('returns 404 for a missing reading and 400 for a malformed id', async () => {
    const user = await signUp();
    const missing = await user.agent
      .put('/api/readings/6de80b93-8352-41f1-9607-fdf721fd765a')
      .send(reading());
    expect(missing.status).toBe(404);
    expect((await user.agent.put('/api/readings/nope').send(reading())).status).toBe(400);
  });

  it('lets only one of two simultaneous moves into the same slot succeed', async () => {
    const user = await signUp();
    const target = newDate();
    const first = await add(user, reading({ date: newDate(), timeSlot: 'FASTING' }));
    const second = await add(user, reading({ date: newDate(), timeSlot: 'FASTING' }));

    const results = await Promise.all(
      [first, second].map((r) =>
        user.agent
          .put(`/api/readings/${r.id}`)
          .send(reading({ date: target, timeSlot: 'FASTING' })),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const loser = results.find((r) => r.status === 409)!;
    expect(errorOf(loser).code).toBe('READING_SLOT_EXISTS');
    expect((await user.agent.get(`/api/readings?date=${target}`)).body.data.pagination.total).toBe(
      1,
    );
  });

  it('returns 404 when the reading was deleted before the update', async () => {
    const user = await signUp();
    const created = await add(user, reading({ date: newDate() }));
    await user.agent.delete(`/api/readings/${created.id}`).expect(200);
    const res = await user.agent
      .put(`/api/readings/${created.id}`)
      .send(reading({ date: created.date }));
    expect(res.status).toBe(404);
    expect(errorOf(res).code).toBe('READING_NOT_FOUND');
  });
});

describe('DELETE /api/readings/:id', () => {
  it('deletes the reading, which can no longer be fetched, and frees the slot', async () => {
    const user = await signUp();
    const date = newDate();
    const created = await add(user, reading({ date, timeSlot: 'AFTER_BREAKFAST' }));

    const res = await user.agent.delete(`/api/readings/${created.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, message: 'Reading deleted successfully.' });

    expect((await user.agent.get(`/api/readings/${created.id}`)).status).toBe(404);
    expect((await user.agent.delete(`/api/readings/${created.id}`)).status).toBe(404);
    await add(user, reading({ date, timeSlot: 'AFTER_BREAKFAST' }));
  });

  it('lets a full day accept a new reading after one is deleted', async () => {
    const user = await signUp();
    const date = newDate();
    await fillDay(user, date);
    const { readings } = (await user.agent.get(`/api/readings?date=${date}`)).body.data;
    await user.agent.delete(`/api/readings/${readings[1].id}`).expect(200);
    await add(user, reading({ date, timeSlot: readings[1].timeSlot, value: 120 }));
  });

  it('rejects a malformed id', async () => {
    const user = await signUp();
    expect((await user.agent.delete('/api/readings/123')).status).toBe(400);
  });
});

describe('data ownership between users', () => {
  it('stops one user reading, updating or deleting another user’s reading', async () => {
    const alice = await signUp();
    const bob = await signUp();
    const date = newDate();
    const secret = await add(alice, reading({ date, value: 321 }));

    const get = await bob.agent.get(`/api/readings/${secret.id}`);
    const put = await bob.agent
      .put(`/api/readings/${secret.id}`)
      .send(reading({ date, value: 100 }));
    const del = await bob.agent.delete(`/api/readings/${secret.id}`);
    for (const res of [get, put, del]) {
      expect(res.status).toBe(404);
      expect(errorOf(res).code).toBe('READING_NOT_FOUND');
    }

    const stillThere = (await alice.agent.get(`/api/readings/${secret.id}`)).body.data.reading;
    expect(stillThere).toMatchObject({ value: 321, date });
  });

  it('does not reveal slot conflicts that belong to another user’s reading', async () => {
    const alice = await signUp();
    const bob = await signUp();
    const date = newDate();
    const aliceReading = await add(alice, reading({ date, timeSlot: 'FASTING' }));
    await add(alice, reading({ date, timeSlot: 'AFTER_LUNCH' }));
    await add(bob, reading({ date, timeSlot: 'AFTER_LUNCH' }));

    // Bob targets Alice's reading with a payload that would conflict if ownership were not checked first.
    const res = await bob.agent
      .put(`/api/readings/${aliceReading.id}`)
      .send(reading({ date, timeSlot: 'AFTER_LUNCH' }));
    expect(res.status).toBe(404);
  });

  it('ignores a user id sent in the body, query or headers', async () => {
    const alice = await signUp();
    const bob = await signUp();
    const date = newDate();

    const spoofed = await bob.agent
      .post(`/api/readings?userId=${alice.id}`)
      .set('X-User-Id', alice.id)
      .send(reading({ date, userId: alice.id }));
    expect(spoofed.status).toBe(400);

    const viaHeader = await bob.agent
      .post('/api/readings')
      .set('X-User-Id', alice.id)
      .send(reading({ date }));
    expect(viaHeader.status).toBe(201);
    const { rows } = await testApp.db.pool.query('SELECT user_id FROM readings WHERE id = $1', [
      viaHeader.body.data.reading.id,
    ]);
    expect(rows[0].user_id).toBe(bob.id);
  });

  it('lets two users record the same date and slots independently', async () => {
    const alice = await signUp();
    const bob = await signUp();
    const date = newDate();
    await fillDay(alice, date);
    await fillDay(bob, date);

    for (const person of [alice, bob]) {
      const { pagination } = (await person.agent.get(`/api/readings?date=${date}`)).body.data;
      expect(pagination.total).toBe(4);
    }
  });
});
