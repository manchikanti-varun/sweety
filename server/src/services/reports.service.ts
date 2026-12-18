import { pool } from '../config/database.js';
import { slotNumberToCode, type ReadingSlotNumber } from '../constants/readings.js';
import { addDays, previousMonthRange, startOfMonth } from '../utils/dates.js';
import type { TrendPeriod } from '../validators/reports.validators.js';

export interface Summary {
  highest: number | null;
  lowest: number | null;
  average: number | null;
  count: number;
}

interface TrendPoint extends Summary {
  date: string;
}

// Aggregates over zero rows give NULL for max, min and avg, and 0 for count,
// which is exactly the empty-report shape. ::float8 makes pg return the rounded
// average as a JS number instead of a string.
const SUMMARY_COLUMNS = `
  MAX(glucose_mg_dl)::int AS highest,
  MIN(glucose_mg_dl)::int AS lowest,
  ROUND(AVG(glucose_mg_dl), 1)::float8 AS average,
  COUNT(*)::int AS count`;

/** Summary of every individual reading in the inclusive range (not an average of daily averages). */
async function summarize(userId: string, startDate: string, endDate: string): Promise<Summary> {
  const { rows } = await pool.query<Summary>(
    `SELECT ${SUMMARY_COLUMNS} FROM readings
     WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3`,
    [userId, startDate, endDate],
  );
  return rows[0]!;
}

async function rangeReport(
  userId: string,
  reportType: 'MONTH_TO_DATE' | 'MONTHLY',
  selectedDate: string,
  startDate: string,
  endDate: string,
) {
  return {
    reportType,
    selectedDate,
    startDate,
    endDate,
    summary: await summarize(userId, startDate, endDate),
  };
}

/**
 * Average to one decimal, rounded half up like PostgreSQL's ROUND on numeric
 * (100.25 becomes 100.3). Integer arithmetic keeps the tie case exact.
 */
function averageToOneDecimal(values: number[]): number {
  const total = values.reduce((sum, value) => sum + value, 0);
  return Math.floor((20 * total + values.length) / (2 * values.length)) / 10;
}

export async function getDailyReport(userId: string, selectedDate: string) {
  // One query: the summary is calculated from exactly the rows that are returned,
  // so the two can never disagree (two separate queries could see different data
  // if a reading changed in between). A day has at most four readings.
  const { rows } = await pool.query<{
    id: string;
    reading_date: string;
    slot: ReadingSlotNumber;
    glucose_mg_dl: number;
  }>(
    `SELECT id, reading_date, slot, glucose_mg_dl FROM readings
     WHERE user_id = $1 AND reading_date = $2 ORDER BY slot`,
    [userId, selectedDate],
  );

  const values = rows.map((row) => row.glucose_mg_dl);
  const summary: Summary =
    values.length === 0
      ? { highest: null, lowest: null, average: null, count: 0 }
      : {
          highest: Math.max(...values),
          lowest: Math.min(...values),
          average: averageToOneDecimal(values),
          count: values.length,
        };

  return {
    reportType: 'DAILY' as const,
    selectedDate,
    startDate: selectedDate,
    endDate: selectedDate,
    summary,
    readings: rows.map((row) => ({
      id: row.id,
      date: row.reading_date,
      timeSlot: slotNumberToCode(row.slot),
      value: row.glucose_mg_dl,
    })),
  };
}

export function getMonthToDateReport(userId: string, selectedDate: string) {
  return rangeReport(
    userId,
    'MONTH_TO_DATE',
    selectedDate,
    startOfMonth(selectedDate),
    selectedDate,
  );
}

export function getPreviousMonthReport(userId: string, selectedDate: string) {
  const { startDate, endDate } = previousMonthRange(selectedDate);
  return rangeReport(userId, 'MONTHLY', selectedDate, startDate, endDate);
}

function trendStartDate(period: TrendPeriod, endDate: string): string {
  if (period === 'mtd') return startOfMonth(endDate);
  return addDays(endDate, period === '7d' ? -6 : -29);
}

export async function getTrends(userId: string, period: TrendPeriod, endDate: string) {
  const startDate = trendStartDate(period, endDate);

  // One grouped query for the whole period. Days without readings produce no row,
  // so they are filled in below as empty points.
  const { rows } = await pool.query<TrendPoint>(
    `SELECT reading_date AS date, ${SUMMARY_COLUMNS} FROM readings
     WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3
     GROUP BY reading_date`,
    [userId, startDate, endDate],
  );
  const byDate = new Map(rows.map((row) => [row.date, row]));

  const points: TrendPoint[] = [];
  for (let date = startDate; date <= endDate; date = addDays(date, 1)) {
    points.push(byDate.get(date) ?? { date, highest: null, lowest: null, average: null, count: 0 });
  }

  return { period, startDate, endDate, points };
}
