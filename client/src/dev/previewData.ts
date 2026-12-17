/**
 * DEVELOPMENT PREVIEW DATA. Fictional values used to preview the dashboard
 * design before the API is connected (Parts 6 to 8). Imported only behind
 * `import.meta.env.DEV`, so production builds never include it.
 *
 * Every number is derived from previewReadingsFor(), so the summary, the daily
 * list and the trend chart always agree with each other.
 */
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { toast } from 'sonner';
import { shiftISODate, todayISO } from '@/lib/dates';
import { READING_SLOTS } from '@/lib/readings';
import type {
  DailyReport,
  DailyReportReading,
  ReportSummary,
  TrendPeriod,
  TrendsReport,
  User,
} from '@/types/api';

export const previewUser: User = {
  id: 'preview-user',
  name: 'Varun Manchikanti',
  email: 'varun@example.com',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const BASE_BY_SLOT = [104, 132, 148, 136];

/** Today: 98, 124, 158 and no dinner reading, as in the approved mockup (380 / 3 = 126.7). */
function previewReadingsFor(date: string): DailyReportReading[] {
  const daysAgo = differenceInCalendarDays(parseISO(todayISO()), parseISO(date));
  if (daysAgo < 0) return [];

  const values =
    daysAgo === 0
      ? [98, 124, 158]
      : daysAgo % 9 === 4
        ? [] // a few days with no readings, to show genuine chart gaps
        : BASE_BY_SLOT.slice(0, 2 + ((daysAgo * 7) % 3)).map(
            (base, slot) => base + ((daysAgo * 37 + slot * 17) % 41) - 20,
          );

  return values.map((value, index) => ({
    id: `preview-${date}-${index}`,
    date,
    timeSlot: READING_SLOTS[index]!.slot,
    value,
  }));
}

function summarize(values: number[]): ReportSummary {
  if (values.length === 0) return { highest: null, lowest: null, average: null, count: 0 };
  const total = values.reduce((sum, value) => sum + value, 0);
  return {
    highest: Math.max(...values),
    lowest: Math.min(...values),
    average: Math.round((total / values.length) * 10) / 10,
    count: values.length,
  };
}

export function getPreviewDailyReport(date: string): DailyReport {
  const readings = previewReadingsFor(date);
  return {
    reportType: 'DAILY',
    selectedDate: date,
    startDate: date,
    endDate: date,
    summary: summarize(readings.map((reading) => reading.value)),
    readings,
  };
}

export function getPreviewTrends(endDate: string, period: TrendPeriod): TrendsReport {
  const startDate =
    period === 'mtd'
      ? `${endDate.slice(0, 7)}-01`
      : shiftISODate(endDate, period === '7d' ? -6 : -29);

  const points = [];
  for (let date = startDate; date <= endDate; date = shiftISODate(date, 1)) {
    points.push({ date, ...summarize(previewReadingsFor(date).map((reading) => reading.value)) });
  }
  return { period, startDate, endDate, points };
}

/** Honest feedback for buttons whose real behaviour arrives in a later part. */
export function notifyPreviewAction(action: string) {
  toast.info(`${action} is not connected yet`, {
    description: 'This screen shows preview data only.',
  });
}
