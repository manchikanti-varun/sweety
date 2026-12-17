import { addDays, format, isValid, parseISO } from 'date-fns';

// Same default as the server's APP_TIMEZONE, so "today" agrees with the API's
// future-date validation even when the browser is set to another zone.
export const APP_TIMEZONE = 'Asia/Kolkata';

/** Today's date as YYYY-MM-DD in the application timezone. */
export function todayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isISODate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value));
}

// parseISO reads a date-only string as local midnight, so formatting it back
// never shifts the day.
export const shiftISODate = (date: string, days: number) =>
  format(addDays(parseISO(date), days), 'yyyy-MM-dd');

/** "Thursday, 17 December 2026" */
export const formatLongDate = (date: string) => format(parseISO(date), 'EEEE, d MMMM yyyy');

/** "17 Dec" */
export const formatShortDate = (date: string) => format(parseISO(date), 'd MMM');

export function greetingFor(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
