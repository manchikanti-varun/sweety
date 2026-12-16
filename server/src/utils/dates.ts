// Calendar arithmetic on YYYY-MM-DD strings. Everything runs in UTC, so the
// server's timezone can never shift a date, and month lengths (leap years
// included) come from the Date implementation instead of being hardcoded.

const toDateString = (date: Date): string => date.toISOString().slice(0, 10);

const parse = (date: string): [year: number, month: number, day: number] => {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return [year, month, day];
};

export function addDays(date: string, days: number): string {
  const [year, month, day] = parse(date);
  return toDateString(new Date(Date.UTC(year, month - 1, day + days)));
}

export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** First and last day of the calendar month before the one containing `date`. */
export function previousMonthRange(date: string): { startDate: string; endDate: string } {
  const [year, month] = parse(date);
  return {
    startDate: toDateString(new Date(Date.UTC(year, month - 2, 1))),
    // Day 0 of a month is the last day of the month before it.
    endDate: toDateString(new Date(Date.UTC(year, month - 1, 0))),
  };
}
