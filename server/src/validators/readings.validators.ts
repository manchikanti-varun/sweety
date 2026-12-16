import { z } from 'zod';
import { env } from '../config/env.js';
import { GLUCOSE_MAX_MG_DL, GLUCOSE_MIN_MG_DL, READING_SLOT_CODES } from '../constants/readings.js';

const MAX_LIMIT = 100;
const MAX_PAGE = 1_000_000;

const INVALID_DATE = 'Enter a valid date in YYYY-MM-DD format.';
const INVALID_VALUE = `Value must be a whole number between ${GLUCOSE_MIN_MG_DL} and ${GLUCOSE_MAX_MG_DL} mg/dl.`;
const INVALID_PAGE = 'Page must be a whole number of at least 1.';
const INVALID_LIMIT = `Limit must be a whole number from 1 to ${MAX_LIMIT}.`;

/** Today's calendar date (YYYY-MM-DD) in the application timezone, not the server's. */
export function todayInAppTimezone(): string {
  // The en-CA locale formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: env.APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

// Dates stay plain strings. Building a JS Date from them and formatting it back
// would be needed only to prove the day exists (2026-02-30 must be rejected).
function isRealCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  if (year < 1900) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

const calendarDate = z
  .string({ error: (issue) => (issue.input === undefined ? 'Date is required.' : INVALID_DATE) })
  .refine(isRealCalendarDate, INVALID_DATE);

const timeSlot = z.enum(READING_SLOT_CODES, {
  error: (issue) =>
    issue.input === undefined ? 'Time slot is required.' : 'Choose a valid time slot.',
});

// Only real JSON integers pass. "145", 145.5, true and null are all rejected,
// never rounded or converted.
const glucoseValue = z
  .number({
    error: (issue) =>
      issue.input === undefined || issue.input === null || issue.input === ''
        ? 'Please enter a glucose value.'
        : INVALID_VALUE,
  })
  .int(INVALID_VALUE)
  .min(GLUCOSE_MIN_MG_DL, INVALID_VALUE)
  .max(GLUCOSE_MAX_MG_DL, INVALID_VALUE);

/** A real calendar day (YYYY-MM-DD) that is not after today in the application timezone. */
export const pastOrTodayDateSchema = z
  .string({ error: (issue) => (issue.input === undefined ? 'Date is required.' : INVALID_DATE) })
  .superRefine((value, ctx) => {
    if (!isRealCalendarDate(value)) {
      ctx.addIssue({ code: 'custom', message: INVALID_DATE });
    } else if (value > todayInAppTimezone()) {
      ctx.addIssue({ code: 'custom', message: 'Date cannot be in the future.' });
    }
  });

/** Body for both creating and replacing a reading. Unknown fields (userId, id, ...) are rejected. */
export const readingInputSchema = z.strictObject({
  date: pastOrTodayDateSchema,
  timeSlot,
  value: glucoseValue,
});

export const readingIdParamsSchema = z.object({
  id: z.uuid('Invalid reading id.'),
});

export const listReadingsQuerySchema = z
  .strictObject({
    page: z
      .string()
      .regex(/^[1-9]\d*$/, INVALID_PAGE)
      .transform(Number)
      .refine((page) => page <= MAX_PAGE, INVALID_PAGE)
      .default(1),
    limit: z
      .string()
      .regex(/^[1-9]\d*$/, INVALID_LIMIT)
      .transform(Number)
      .refine((limit) => limit <= MAX_LIMIT, INVALID_LIMIT)
      .default(20),
    date: calendarDate.optional(),
    startDate: calendarDate.optional(),
    endDate: calendarDate.optional(),
    timeSlot: timeSlot.optional(),
  })
  .superRefine((query, ctx) => {
    if (query.date && (query.startDate || query.endDate)) {
      ctx.addIssue({
        code: 'custom',
        path: ['date'],
        message: 'Use either date or startDate/endDate, not both.',
      });
    }
    if (query.startDate && query.endDate && query.startDate > query.endDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['startDate'],
        message: 'startDate cannot be later than endDate.',
      });
    }
  });

export type ReadingInput = z.infer<typeof readingInputSchema>;
export type ListReadingsQuery = z.infer<typeof listReadingsQuerySchema>;
