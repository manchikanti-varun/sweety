import { z } from 'zod';
import { isISODate, todayISO } from '@/lib/dates';
import { GLUCOSE_MAX, GLUCOSE_MIN, isReadingSlot } from '@/lib/readings';
import type { ReadingSlot } from '@/types/api';

const RANGE_MESSAGE = `Value must be a whole number between ${GLUCOSE_MIN} and ${GLUCOSE_MAX} mg/dl.`;

/**
 * The reading form. Inputs arrive as strings; the output is the exact API body.
 * The value is checked as text first ("12.5" and "1e2" are rejected) and only then
 * converted, so nothing is rounded, truncated or turned into 0 by accident.
 */
export const readingFormSchema = z.object({
  date: z
    .string()
    .min(1, 'Please choose a date.')
    .refine(isISODate, 'Please enter a valid date.')
    .refine((date) => date <= todayISO(), 'Date cannot be in the future.'),
  timeSlot: z
    .string()
    .refine(isReadingSlot, 'Please choose a time slot.')
    .transform((slot) => slot as ReadingSlot),
  value: z
    .string()
    .trim()
    .min(1, 'Please enter a glucose value.')
    .regex(/^\d+$/, RANGE_MESSAGE)
    .transform(Number)
    .refine((value) => value >= GLUCOSE_MIN && value <= GLUCOSE_MAX, RANGE_MESSAGE),
});

export type ReadingFormInput = z.input<typeof readingFormSchema>;
export type ReadingFormValues = z.output<typeof readingFormSchema>;
