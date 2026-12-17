import { api } from '@/lib/api';
import type { DailyReport, Reading, ReadingInput, ReadingList, ReadingSlot } from '@/types/api';

// Paths are relative to the shared client's base URL, which already ends in /api.

export interface HistoryFilters {
  page: number;
  limit: number;
  startDate?: string;
  endDate?: string;
  timeSlot?: ReadingSlot;
}

export async function fetchDailyReport(date: string): Promise<DailyReport> {
  const { data } = await api.get<{ data: DailyReport }>('/reports/daily', { params: { date } });
  return data.data;
}

export async function fetchReadings(filters: HistoryFilters): Promise<ReadingList> {
  // The server rejects unknown or empty parameters. Unset filters are undefined,
  // which Axios leaves out of the query string.
  const { data } = await api.get<{ data: ReadingList }>('/readings', { params: filters });
  return data.data;
}

export async function createReading(input: ReadingInput): Promise<Reading> {
  const { data } = await api.post<{ data: { reading: Reading } }>('/readings', input);
  return data.data.reading;
}

export async function updateReading(id: string, input: ReadingInput): Promise<Reading> {
  const { data } = await api.put<{ data: { reading: Reading } }>(`/readings/${id}`, input);
  return data.data.reading;
}

export async function deleteReading(id: string): Promise<void> {
  await api.delete(`/readings/${id}`);
}
