import { describe, expect, it } from 'vitest';
import {
  GLUCOSE_MAX_MG_DL,
  GLUCOSE_MIN_MG_DL,
  READING_SLOT_CODES,
  READING_SLOT_LABELS,
  READING_SLOT_NUMBERS,
  isReadingSlotCode,
  isReadingSlotNumber,
  slotCodeToNumber,
  slotLabel,
  slotNumberToCode,
} from '../../src/constants/readings.js';

describe('reading constants', () => {
  it('defines the assignment glucose range', () => {
    expect([GLUCOSE_MIN_MG_DL, GLUCOSE_MAX_MG_DL]).toEqual([40, 600]);
  });

  it('maps slot identifiers to the database numbers', () => {
    expect(READING_SLOT_NUMBERS).toEqual({
      FASTING: 1,
      AFTER_BREAKFAST: 2,
      AFTER_LUNCH: 3,
      AFTER_DINNER: 4,
    });
  });

  it('uses the labels from the assignment', () => {
    expect(READING_SLOT_LABELS).toEqual({
      FASTING: 'Morning (fasting)',
      AFTER_BREAKFAST: 'After breakfast',
      AFTER_LUNCH: 'After lunch',
      AFTER_DINNER: 'After dinner',
    });
  });

  it('keeps codes, numbers and labels consistent for every slot', () => {
    expect([...READING_SLOT_CODES].sort()).toEqual(Object.keys(READING_SLOT_NUMBERS).sort());
    for (const code of READING_SLOT_CODES) {
      expect(slotNumberToCode(slotCodeToNumber(code))).toBe(code);
      expect(slotLabel(code)).toBe(READING_SLOT_LABELS[code]);
      expect(slotLabel(slotCodeToNumber(code))).toBe(READING_SLOT_LABELS[code]);
    }
    expect(READING_SLOT_CODES.map(slotCodeToNumber)).toEqual([1, 2, 3, 4]);
  });

  it('guards identifiers and numbers', () => {
    expect(isReadingSlotCode('AFTER_LUNCH')).toBe(true);
    for (const bad of ['after_lunch', 'toString', '__proto__', '', 3, null, undefined]) {
      expect(isReadingSlotCode(bad)).toBe(false);
    }
    for (const ok of [1, 2, 3, 4]) expect(isReadingSlotNumber(ok)).toBe(true);
    for (const bad of [0, 5, 1.5, '1', NaN, null]) expect(isReadingSlotNumber(bad)).toBe(false);
  });
});
