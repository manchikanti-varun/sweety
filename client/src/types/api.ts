// Shapes returned by the Sweety API (see the README). Field names match the JSON exactly.

export type ReadingSlot = 'FASTING' | 'AFTER_BREAKFAST' | 'AFTER_LUNCH' | 'AFTER_DINNER';

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

/** Every metric is null when the period has no readings; count is then 0. */
export interface ReportSummary {
  highest: number | null;
  lowest: number | null;
  average: number | null;
  count: number;
}

export interface DailyReportReading {
  id: string;
  date: string;
  timeSlot: ReadingSlot;
  value: number;
}

export interface DailyReport {
  reportType: 'DAILY';
  selectedDate: string;
  startDate: string;
  endDate: string;
  summary: ReportSummary;
  readings: DailyReportReading[];
}

export type TrendPeriod = '7d' | '30d' | 'mtd';

export interface TrendPoint extends ReportSummary {
  date: string;
}

export interface TrendsReport {
  period: TrendPeriod;
  startDate: string;
  endDate: string;
  points: TrendPoint[];
}
