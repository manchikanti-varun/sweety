import type { ReadingSlot } from '@/types/api';

/** The four daily time slots, in the order they happen. */
export const READING_SLOTS: readonly { slot: ReadingSlot; label: string }[] = [
  { slot: 'FASTING', label: 'Morning (fasting)' },
  { slot: 'AFTER_BREAKFAST', label: 'After breakfast' },
  { slot: 'AFTER_LUNCH', label: 'After lunch' },
  { slot: 'AFTER_DINNER', label: 'After dinner' },
];

export const MAX_READINGS_PER_DAY = READING_SLOTS.length;
