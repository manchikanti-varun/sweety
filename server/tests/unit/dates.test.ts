import { describe, expect, it } from 'vitest';
import { addDays, previousMonthRange, startOfMonth } from '../../src/utils/dates.js';

describe('previousMonthRange', () => {
  it.each([
    ['2026-10-15', '2026-09-01', '2026-09-30'],
    ['2026-01-20', '2025-12-01', '2025-12-31'],
    ['2024-03-10', '2024-02-01', '2024-02-29'],
    ['2025-03-10', '2025-02-01', '2025-02-28'],
    ['2026-05-31', '2026-04-01', '2026-04-30'],
    ['2026-03-31', '2026-02-01', '2026-02-28'],
    ['2026-12-01', '2026-11-01', '2026-11-30'],
    ['2000-03-01', '2000-02-01', '2000-02-29'],
    ['1900-03-01', '1900-02-01', '1900-02-28'],
  ])('%s -> %s to %s', (date, startDate, endDate) => {
    expect(previousMonthRange(date)).toEqual({ startDate, endDate });
  });
});

describe('addDays and startOfMonth', () => {
  it.each([
    ['2026-10-15', -6, '2026-10-09'],
    ['2026-01-03', -6, '2025-12-28'],
    ['2026-10-15', -29, '2026-09-16'],
    ['2024-03-01', -1, '2024-02-29'],
    ['2025-12-31', 1, '2026-01-01'],
  ])('%s %i days = %s', (date, days, expected) => {
    expect(addDays(date, days)).toBe(expected);
  });

  it('finds the first day of the month', () => {
    expect(startOfMonth('2026-10-15')).toBe('2026-10-01');
    expect(startOfMonth('2026-10-01')).toBe('2026-10-01');
  });
});
