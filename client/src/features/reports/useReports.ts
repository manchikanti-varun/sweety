import { useQuery } from '@tanstack/react-query';
import { readingKeys, useUserId } from '@/features/readings/useReadings';
import type { RangeReportType, TrendPeriod } from '@/types/api';
import * as reportsApi from './reports.api';

/** Month-to-date or previous-month summary for the selected date. */
export function useRangeReport(type: RangeReportType, date: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: readingKeys.range(userId, type, date),
    queryFn: () => reportsApi.fetchRangeReport(type, date),
    enabled: Boolean(userId),
  });
}

/** One point per day ending on `date`. `enabled` lets a page wait for the date it needs. */
export function useTrends(date: string | undefined, period: TrendPeriod, { enabled = true } = {}) {
  const userId = useUserId();
  return useQuery({
    queryKey: readingKeys.trends(userId, date ?? '', period),
    queryFn: () => reportsApi.fetchTrends(date!, period),
    enabled: enabled && Boolean(userId) && Boolean(date),
  });
}
