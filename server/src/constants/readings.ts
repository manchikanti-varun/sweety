/**
 * Domain constants for glucose readings. The database enforces the same rules
 * with CHECK constraints (migrations 0002 and 0003); tests assert that both
 * sides agree.
 */

/** Whole-number glucose limits in mg/dL, inclusive. */
export const GLUCOSE_MIN_MG_DL = 40;
export const GLUCOSE_MAX_MG_DL = 600;

/**
 * Time slots of the day. The database stores the number; the public API uses the
 * string identifier (e.g. "AFTER_LUNCH"). Never write the numbers inline.
 */
export const READING_SLOT_NUMBERS = {
  FASTING: 1,
  AFTER_BREAKFAST: 2,
  AFTER_LUNCH: 3,
  AFTER_DINNER: 4,
} as const;

export type ReadingSlotCode = keyof typeof READING_SLOT_NUMBERS;
export type ReadingSlotNumber = (typeof READING_SLOT_NUMBERS)[ReadingSlotCode];

export const READING_SLOT_LABELS: Readonly<Record<ReadingSlotCode, string>> = {
  FASTING: 'Morning (fasting)',
  AFTER_BREAKFAST: 'After breakfast',
  AFTER_LUNCH: 'After lunch',
  AFTER_DINNER: 'After dinner',
};

/** Slot identifiers in chronological order. Usable as a `z.enum` source. */
export const READING_SLOT_CODES = [
  'FASTING',
  'AFTER_BREAKFAST',
  'AFTER_LUNCH',
  'AFTER_DINNER',
] as const satisfies readonly ReadingSlotCode[];

/** One reading per slot per day. */
export const MAX_READINGS_PER_DAY = READING_SLOT_CODES.length;

const CODE_BY_NUMBER: Readonly<Record<ReadingSlotNumber, ReadingSlotCode>> = {
  1: 'FASTING',
  2: 'AFTER_BREAKFAST',
  3: 'AFTER_LUNCH',
  4: 'AFTER_DINNER',
};

export function isReadingSlotCode(value: unknown): value is ReadingSlotCode {
  return typeof value === 'string' && Object.hasOwn(READING_SLOT_NUMBERS, value);
}

export function isReadingSlotNumber(value: unknown): value is ReadingSlotNumber {
  return typeof value === 'number' && Object.hasOwn(CODE_BY_NUMBER, value);
}

/** API identifier to database number, e.g. "AFTER_LUNCH" to 3. */
export function slotCodeToNumber(code: ReadingSlotCode): ReadingSlotNumber {
  return READING_SLOT_NUMBERS[code];
}

/** Database number to API identifier, e.g. 3 to "AFTER_LUNCH". */
export function slotNumberToCode(slot: ReadingSlotNumber): ReadingSlotCode {
  return CODE_BY_NUMBER[slot];
}

/** Human-readable label for a slot identifier or database number. */
export function slotLabel(slot: ReadingSlotCode | ReadingSlotNumber): string {
  const code = typeof slot === 'number' ? slotNumberToCode(slot) : slot;
  return READING_SLOT_LABELS[code];
}
