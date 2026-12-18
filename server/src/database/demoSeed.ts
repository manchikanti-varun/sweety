import type pg from 'pg';
import { slotCodeToNumber, type ReadingSlotCode } from '../constants/readings.js';
import { hashPassword } from '../services/auth.service.js';
import { addDays, previousMonthRange } from '../utils/dates.js';
import { registerSchema } from '../validators/auth.validators.js';

/**
 * The demo account always has this id. The seed only ever works on the account with
 * this id AND the configured email, so it can never take over someone else's account.
 */
export const DEMO_USER_ID = 'a0a0a0a0-5eed-4de0-8000-000000000001';

export const DEFAULT_DEMO_ACCOUNT = {
  name: 'Aarav Sharma',
  email: 'demo@example.com',
  password: 'SweetyDemo@123',
};

export class DemoSeedError extends Error {}

// ---------------------------------------------------------------------------
// Safety
// ---------------------------------------------------------------------------

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * The demo account has a publicly known password, so seeding is allowed without
 * asking only for local development: NODE_ENV=development AND a database on this
 * machine. Anything else (Docker, which runs NODE_ENV=production, or any remote
 * database) needs an explicit ALLOW_DEMO_SEED=true for that run.
 */
export function assertSeedAllowed(options: {
  nodeEnv: string;
  databaseUrl: string;
  allowDemoSeed?: string;
}): void {
  if (options.allowDemoSeed === 'true') return;
  let host = '';
  try {
    host = new URL(options.databaseUrl).hostname;
  } catch {
    // An unparsable URL is not treated as local.
  }
  if (options.nodeEnv === 'development' && LOCAL_HOSTS.has(host)) return;
  throw new DemoSeedError(
    'Refusing to create the demo account: it has a public password and this does not look like a ' +
      'local development database. If this database is a disposable demo environment, run the ' +
      'seed again with ALLOW_DEMO_SEED=true.',
  );
}

/** Demo account details from DEMO_NAME / DEMO_EMAIL / DEMO_PASSWORD, checked like a registration. */
export function demoAccountFromEnv(source: NodeJS.ProcessEnv) {
  const result = registerSchema.safeParse({
    name: source.DEMO_NAME || DEFAULT_DEMO_ACCOUNT.name,
    email: source.DEMO_EMAIL || DEFAULT_DEMO_ACCOUNT.email,
    password: source.DEMO_PASSWORD || DEFAULT_DEMO_ACCOUNT.password,
  });
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new DemoSeedError(`Invalid demo account settings (${details}).`);
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Sample data (fictional, deterministic)
// ---------------------------------------------------------------------------

/**
 * Ranges used only to generate believable sample numbers. They are not medical
 * thresholds or targets.
 */
const SAMPLE_RANGES: Record<ReadingSlotCode, [min: number, max: number]> = {
  FASTING: [85, 125],
  AFTER_BREAKFAST: [105, 165],
  AFTER_LUNCH: [110, 185],
  AFTER_DINNER: [105, 175],
};
const SLOTS: ReadingSlotCode[] = ['FASTING', 'AFTER_BREAKFAST', 'AFTER_LUNCH', 'AFTER_DINNER'];

/** Today's readings, fixed so the dashboard opens on 98 / 124 / 158 (average 126.7), dinner empty. */
const TODAY_READINGS: [ReadingSlotCode, number][] = [
  ['FASTING', 98],
  ['AFTER_BREAKFAST', 124],
  ['AFTER_LUNCH', 158],
];

/** A number in [0, 1) that depends only on the text (FNV-1a hash). Same input, same number. */
function unitHash(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 2 ** 32;
}

const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);

/**
 * A sample value for one date and slot. A slow wave (period of about 11 days) plus
 * per-reading noise gives a chart that drifts naturally without being smooth or wild.
 */
export function sampleValue(date: string, slot: ReadingSlotCode): number {
  const [min, max] = SAMPLE_RANGES[slot];
  const wave = Math.sin((dayNumber(date) * 2 * Math.PI) / 11 + SLOTS.indexOf(slot));
  const noise = unitHash(`${date}:${slot}`) - 0.5;
  const position = Math.min(1, Math.max(0, 0.5 + 0.3 * wave + 0.45 * noise));
  return Math.round(min + position * (max - min));
}

// Share of older days with no readings, two readings or three readings; the rest are complete.
const MISSING_RATE = 0.02;
const TWO_READING_RATE = 0.04;
const THREE_READING_RATE = 0.12;
/** The previous month gets more than this many readings, so its report and CSV show pagination. */
const PREVIOUS_MONTH_MINIMUM = 100;

/** Which slots a past day has: usually all four, sometimes three or two, rarely none. */
function slotsForDay(date: string, today: string): ReadingSlotCode[] {
  const daysAgo = dayNumber(today) - dayNumber(date);
  if (daysAgo === 1) return SLOTS; // yesterday is always complete
  // One guaranteed gap in the last 30 days, so the 30-day chart shows a real break.
  if (daysAgo === 12) return [];
  const roll = unitHash(`${date}:day`);
  // The last week stays well filled for the 7-day chart.
  if (daysAgo <= 7) return roll < 0.25 ? SLOTS.filter((slot) => slot !== skippedSlot(date)) : SLOTS;
  if (roll < MISSING_RATE) return [];
  if (roll < MISSING_RATE + TWO_READING_RATE) {
    return SLOTS.filter((slot) => slot === 'FASTING' || slot === 'AFTER_DINNER');
  }
  if (roll < MISSING_RATE + TWO_READING_RATE + THREE_READING_RATE) {
    return SLOTS.filter((slot) => slot !== skippedSlot(date));
  }
  return SLOTS;
}

const skippedSlot = (date: string) => SLOTS[1 + Math.floor(unitHash(`${date}:skip`) * 3)];

export interface PlannedReading {
  date: string;
  slot: ReadingSlotCode;
  value: number;
}

/**
 * Every sample reading from the start date to today: the last 60 days, extended back to
 * the first day of the previous month when that is earlier. Nothing after today.
 */
export function planDemoReadings(today: string): {
  startDate: string;
  endDate: string;
  readings: PlannedReading[];
} {
  const sixtyDaysBack = addDays(today, -59);
  const previousMonth = previousMonthRange(today);
  const startDate =
    previousMonth.startDate < sixtyDaysBack ? previousMonth.startDate : sixtyDaysBack;

  const slotsByDate = new Map<string, ReadingSlotCode[]>();
  for (let date = startDate; date < today; date = addDays(date, 1))
    slotsByDate.set(date, slotsForDay(date, today));

  // Short months can fall below the minimum; complete their partial days, oldest first,
  // until they pass it. Empty days stay empty so the charts keep a real gap.
  const inPreviousMonth = [...slotsByDate.keys()].filter(
    (date) => date >= previousMonth.startDate && date <= previousMonth.endDate,
  );
  let previousMonthCount = inPreviousMonth.reduce(
    (sum, date) => sum + slotsByDate.get(date)!.length,
    0,
  );
  for (const date of inPreviousMonth) {
    if (previousMonthCount > PREVIOUS_MONTH_MINIMUM) break;
    const slots = slotsByDate.get(date)!;
    if (slots.length > 0 && slots.length < SLOTS.length) {
      previousMonthCount += SLOTS.length - slots.length;
      slotsByDate.set(date, SLOTS);
    }
  }

  const readings: PlannedReading[] = [];
  for (const [date, slots] of slotsByDate) {
    for (const slot of slots) readings.push({ date, slot, value: sampleValue(date, slot) });
  }
  for (const [slot, value] of TODAY_READINGS) readings.push({ date: today, slot, value });
  return { startDate, endDate: today, readings };
}

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

export interface DemoSeedResult {
  accountCreated: boolean;
  email: string;
  startDate: string;
  endDate: string;
  inserted: number;
  preserved: number;
  totalReadings: number;
}

/**
 * Creates the demo account if needed and adds any sample readings that are missing.
 * Safe to run repeatedly: an existing account keeps its password, existing readings
 * (including ones the user edited) are never changed, and other users are never read or
 * written. Everything happens in one transaction, so a failure leaves nothing behind.
 */
export async function seedDemoData(
  pool: pg.Pool,
  account: { name: string; email: string; password: string },
  today: string,
): Promise<DemoSeedResult> {
  const plan = planDemoReadings(today);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Lock the matching rows so two seeds cannot race each other.
    const { rows: matches } = await client.query<{ id: string; email: string }>(
      'SELECT id, email FROM users WHERE id = $1 OR email = $2 FOR UPDATE',
      [DEMO_USER_ID, account.email],
    );
    const demo = matches.find((row) => row.id === DEMO_USER_ID && row.email === account.email);
    if (!demo && matches.length > 0) {
      throw new DemoSeedError(
        matches.some((row) => row.email === account.email)
          ? `An account with ${account.email} already exists and was not created by the seed script. ` +
              'It has not been changed. Set DEMO_EMAIL to a different address to create the demo account.'
          : 'The demo account id is already used by an account with a different email. Nothing was changed.',
      );
    }

    if (!demo) {
      await client.query(
        'INSERT INTO users (id, name, email, password_hash) VALUES ($1, $2, $3, $4)',
        [DEMO_USER_ID, account.name, account.email, await hashPassword(account.password)],
      );
    }

    // One statement for all rows. A slot that already has a reading (the sample, or a
    // value the user edited) is skipped by the unique constraint, never overwritten.
    const { rowCount } = await client.query(
      `INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl)
       SELECT $1, sample.reading_date, sample.slot, sample.value
       FROM unnest($2::date[], $3::smallint[], $4::smallint[]) AS sample(reading_date, slot, value)
       ON CONFLICT (user_id, reading_date, slot) DO NOTHING`,
      [
        DEMO_USER_ID,
        plan.readings.map((reading) => reading.date),
        plan.readings.map((reading) => slotCodeToNumber(reading.slot)),
        plan.readings.map((reading) => reading.value),
      ],
    );
    const { rows: totals } = await client.query<{ total: number }>(
      'SELECT count(*)::int AS total FROM readings WHERE user_id = $1',
      [DEMO_USER_ID],
    );

    await client.query('COMMIT');
    const inserted = rowCount ?? 0;
    return {
      accountCreated: !demo,
      email: account.email,
      startDate: plan.startDate,
      endDate: plan.endDate,
      inserted,
      preserved: plan.readings.length - inserted,
      totalReadings: totals[0]!.total,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
