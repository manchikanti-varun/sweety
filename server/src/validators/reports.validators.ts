import { z } from 'zod';
import { pastOrTodayDateSchema } from './readings.validators.js';

export const TREND_PERIODS = ['7d', '30d', 'mtd'] as const;

// Omitting the date means "today" in the application timezone (filled in by the controller).
export const reportQuerySchema = z.strictObject({
  date: pastOrTodayDateSchema.optional(),
});

export const trendsQuerySchema = z.strictObject({
  date: pastOrTodayDateSchema.optional(),
  period: z.enum(TREND_PERIODS, { error: 'Period must be one of 7d, 30d or mtd.' }).default('7d'),
});

export type TrendPeriod = (typeof TREND_PERIODS)[number];
