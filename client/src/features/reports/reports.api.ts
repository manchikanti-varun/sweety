import { api } from '@/lib/api';
import type { RangeReport, RangeReportType, TrendPeriod, TrendsReport } from '@/types/api';

export async function fetchRangeReport(type: RangeReportType, date: string): Promise<RangeReport> {
  const { data } = await api.get<{ data: RangeReport }>(`/reports/${type}`, { params: { date } });
  return data.data;
}

export async function fetchTrends(date: string, period: TrendPeriod): Promise<TrendsReport> {
  const { data } = await api.get<{ data: TrendsReport }>('/reports/trends', {
    params: { date, period },
  });
  return data.data;
}
