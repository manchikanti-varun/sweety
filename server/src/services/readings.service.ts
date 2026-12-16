import { pool } from '../config/database.js';
import {
  MAX_READINGS_PER_DAY,
  READING_SLOT_LABELS,
  slotCodeToNumber,
  slotNumberToCode,
  type ReadingSlotCode,
  type ReadingSlotNumber,
} from '../constants/readings.js';
import { AppError } from '../utils/AppError.js';
import type { ListReadingsQuery, ReadingInput } from '../validators/readings.validators.js';

export interface Reading {
  id: string;
  date: string;
  timeSlot: ReadingSlotCode;
  value: number;
  createdAt: Date;
  updatedAt: Date;
}

interface ReadingRow {
  id: string;
  reading_date: string;
  slot: ReadingSlotNumber;
  glucose_mg_dl: number;
  created_at: Date;
  updated_at: Date;
}

const READING_COLUMNS = 'id, reading_date, slot, glucose_mg_dl, created_at, updated_at';
const UNIQUE_VIOLATION = '23505';
const SLOT_UNIQUE_CONSTRAINT = 'readings_user_date_slot_unique';

const toReading = (row: ReadingRow): Reading => ({
  id: row.id,
  date: row.reading_date,
  timeSlot: slotNumberToCode(row.slot),
  value: row.glucose_mg_dl,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const readingNotFound = () => new AppError(404, 'READING_NOT_FOUND', 'Reading not found.');

function slotExistsError(timeSlot: ReadingSlotCode): AppError {
  const label = READING_SLOT_LABELS[timeSlot];
  const article = /^[aeiou]/i.test(label) ? 'an' : 'a';
  return new AppError(
    409,
    'READING_SLOT_EXISTS',
    `You already have ${article} ${label} reading for this date.`,
  );
}

const dailyLimitError = () =>
  new AppError(
    409,
    'DAILY_LIMIT_REACHED',
    `You can add only ${MAX_READINGS_PER_DAY} readings per day.`,
  );

/**
 * Friendly pre-check: throws if the user's other readings on that date already
 * fill the day, or already use the slot. When updating, `ignoreReadingId` keeps a
 * reading from conflicting with itself. This check can lose a race; the unique
 * constraint in the database is what finally guarantees correctness.
 */
async function assertSlotAvailable(
  userId: string,
  date: string,
  timeSlot: ReadingSlotCode,
  ignoreReadingId: string | null = null,
): Promise<void> {
  const { rows } = await pool.query<{ slot: number }>(
    `SELECT slot FROM readings
     WHERE user_id = $1 AND reading_date = $2 AND ($3::uuid IS NULL OR id <> $3::uuid)`,
    [userId, date, ignoreReadingId],
  );

  if (rows.length >= MAX_READINGS_PER_DAY) throw dailyLimitError();
  if (rows.some((row) => row.slot === slotCodeToNumber(timeSlot))) throw slotExistsError(timeSlot);
}

/** Turns a lost race on the unique constraint into the same friendly error as the pre-check. */
async function rethrowSlotConflict(
  error: unknown,
  userId: string,
  { date, timeSlot }: ReadingInput,
  ignoreReadingId: string | null = null,
): Promise<never> {
  const pgError = error as { code?: string; constraint?: string };
  if (pgError.code !== UNIQUE_VIOLATION || pgError.constraint !== SLOT_UNIQUE_CONSTRAINT) {
    throw error;
  }
  await assertSlotAvailable(userId, date, timeSlot, ignoreReadingId);
  throw slotExistsError(timeSlot);
}

export async function createReading(userId: string, input: ReadingInput): Promise<Reading> {
  await assertSlotAvailable(userId, input.date, input.timeSlot);

  try {
    const { rows } = await pool.query<ReadingRow>(
      `INSERT INTO readings (user_id, reading_date, slot, glucose_mg_dl)
       VALUES ($1, $2, $3, $4) RETURNING ${READING_COLUMNS}`,
      [userId, input.date, slotCodeToNumber(input.timeSlot), input.value],
    );
    return toReading(rows[0]!);
  } catch (error) {
    return rethrowSlotConflict(error, userId, input);
  }
}

export async function listReadings(userId: string, query: ListReadingsQuery) {
  const conditions = ['user_id = $1'];
  const params: unknown[] = [userId];
  const addFilter = (sql: string, value: unknown) => {
    params.push(value);
    conditions.push(sql.replace('?', `$${params.length}`));
  };

  if (query.date) addFilter('reading_date = ?', query.date);
  if (query.startDate) addFilter('reading_date >= ?', query.startDate);
  if (query.endDate) addFilter('reading_date <= ?', query.endDate);
  if (query.timeSlot) addFilter('slot = ?', slotCodeToNumber(query.timeSlot));
  const where = conditions.join(' AND ');

  const offset = (query.page - 1) * query.limit;
  const [pageResult, countResult] = await Promise.all([
    pool.query<ReadingRow>(
      `SELECT ${READING_COLUMNS} FROM readings WHERE ${where}
       ORDER BY reading_date DESC, slot ASC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, query.limit, offset],
    ),
    pool.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM readings WHERE ${where}`,
      params,
    ),
  ]);

  const total = countResult.rows[0]!.total;
  const totalPages = Math.ceil(total / query.limit);
  return {
    readings: pageResult.rows.map(toReading),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1,
    },
  };
}

export async function getReading(userId: string, readingId: string): Promise<Reading> {
  const { rows } = await pool.query<ReadingRow>(
    `SELECT ${READING_COLUMNS} FROM readings WHERE id = $1 AND user_id = $2`,
    [readingId, userId],
  );
  if (!rows[0]) throw readingNotFound();
  return toReading(rows[0]);
}

export async function updateReading(
  userId: string,
  readingId: string,
  input: ReadingInput,
): Promise<Reading> {
  // Ownership first, so conflict messages are never shown for someone else's reading.
  await getReading(userId, readingId);
  await assertSlotAvailable(userId, input.date, input.timeSlot, readingId);

  try {
    const { rows } = await pool.query<ReadingRow>(
      `UPDATE readings SET reading_date = $3, slot = $4, glucose_mg_dl = $5
       WHERE id = $1 AND user_id = $2 RETURNING ${READING_COLUMNS}`,
      [readingId, userId, input.date, slotCodeToNumber(input.timeSlot), input.value],
    );
    // No row means it was deleted after the ownership check above.
    if (!rows[0]) throw readingNotFound();
    return toReading(rows[0]);
  } catch (error) {
    return rethrowSlotConflict(error, userId, input, readingId);
  }
}

export async function deleteReading(userId: string, readingId: string): Promise<void> {
  const { rowCount } = await pool.query('DELETE FROM readings WHERE id = $1 AND user_id = $2', [
    readingId,
    userId,
  ]);
  if (rowCount === 0) throw readingNotFound();
}
