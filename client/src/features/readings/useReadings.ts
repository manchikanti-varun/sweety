import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentUser } from '@/features/auth/useAuth';
import type { RangeReportType, ReadingInput, TrendPeriod } from '@/types/api';
import * as readingsApi from './readings.api';

/**
 * Query keys start with the signed-in user's id, so one user's cached data can
 * never be served to another. Everything a reading change can affect lives under
 * ['reports', userId] or ['readings', userId], which is what mutations invalidate,
 * so every report and trend refreshes after a reading is added, edited or deleted.
 */
export const readingKeys = {
  reports: (userId: string) => ['reports', userId] as const,
  daily: (userId: string, date: string) => ['reports', userId, 'daily', date] as const,
  range: (userId: string, type: RangeReportType, date: string) =>
    ['reports', userId, type, date] as const,
  trends: (userId: string, date: string, period: TrendPeriod) =>
    ['reports', userId, 'trends', date, period] as const,
  history: (userId: string) => ['readings', userId] as const,
  historyPage: (userId: string, filters: readingsApi.HistoryFilters) =>
    ['readings', userId, filters] as const,
};

export function useUserId() {
  return useCurrentUser().data?.id ?? '';
}

/** Summary and readings for one day. Shared by the dashboard and the reading dialog. */
export function useDailyReport(date: string, { enabled = true } = {}) {
  const userId = useUserId();
  return useQuery({
    queryKey: readingKeys.daily(userId, date),
    queryFn: () => readingsApi.fetchDailyReport(date),
    enabled: enabled && Boolean(userId),
  });
}

export function useReadingHistory(filters: readingsApi.HistoryFilters, { enabled = true } = {}) {
  const userId = useUserId();
  return useQuery({
    queryKey: readingKeys.historyPage(userId, filters),
    queryFn: () => readingsApi.fetchReadings(filters),
    enabled: enabled && Boolean(userId),
    // Keep showing the current page while the next one loads, instead of flashing a skeleton.
    placeholderData: keepPreviousData,
  });
}

function useRefreshReadingData() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: readingKeys.reports(userId) }),
      queryClient.invalidateQueries({ queryKey: readingKeys.history(userId) }),
    ]);
}

/** Creates a reading, or replaces one when an id is given. */
export function useSaveReading() {
  const refresh = useRefreshReadingData();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: ReadingInput }) =>
      id ? readingsApi.updateReading(id, input) : readingsApi.createReading(input),
    onSuccess: refresh,
  });
}

export function useDeleteReading() {
  const refresh = useRefreshReadingData();
  return useMutation({
    mutationFn: readingsApi.deleteReading,
    onSuccess: refresh,
  });
}

/** Re-reads everything after a conflict or a missing reading, so the screen matches the server. */
export function useRefreshAfterConflict() {
  return useRefreshReadingData();
}
