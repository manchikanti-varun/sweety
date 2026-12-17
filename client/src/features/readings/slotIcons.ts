import { Coffee, Moon, Sun, Sunrise, type LucideIcon } from 'lucide-react';
import type { ReadingSlot } from '@/types/api';

export const SLOT_ICONS: Record<ReadingSlot, LucideIcon> = {
  FASTING: Sunrise,
  AFTER_BREAKFAST: Coffee,
  AFTER_LUNCH: Sun,
  AFTER_DINNER: Moon,
};
