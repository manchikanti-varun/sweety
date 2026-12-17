import type { ReadingSlot } from '@/types/api';

/** The four daily time slots, in the order they happen. */
export const READING_SLOTS: readonly { slot: ReadingSlot; label: string }[] = [
  { slot: 'FASTING', label: 'Morning (fasting)' },
  { slot: 'AFTER_BREAKFAST', label: 'After breakfast' },
  { slot: 'AFTER_LUNCH', label: 'After lunch' },
  { slot: 'AFTER_DINNER', label: 'After dinner' },
];

export const MAX_READINGS_PER_DAY = READING_SLOTS.length;
export const GLUCOSE_MIN = 40;
export const GLUCOSE_MAX = 600;

export const isReadingSlot = (value: unknown): value is ReadingSlot =>
  READING_SLOTS.some(({ slot }) => slot === value);

export const slotLabel = (slot: ReadingSlot) =>
  READING_SLOTS.find((item) => item.slot === slot)?.label ?? slot;

/** Same wording as the server: "You already have an After lunch reading for this date." */
export function slotTakenMessage(slot: ReadingSlot): string {
  const label = slotLabel(slot);
  const article = /^[aeiou]/i.test(label) ? 'an' : 'a';
  return `You already have ${article} ${label} reading for this date.`;
}

export const DAILY_LIMIT_MESSAGE = `You can add only ${MAX_READINGS_PER_DAY} readings per day.`;
