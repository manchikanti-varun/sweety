import {
  Coffee,
  EllipsisVertical,
  Moon,
  Pencil,
  Plus,
  Sun,
  Sunrise,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { READING_SLOTS } from '@/lib/readings';
import type { DailyReportReading, ReadingSlot } from '@/types/api';

const SLOT_ICONS: Record<ReadingSlot, LucideIcon> = {
  FASTING: Sunrise,
  AFTER_BREAKFAST: Coffee,
  AFTER_LUNCH: Sun,
  AFTER_DINNER: Moon,
};

interface DailyReadingsProps {
  title: string;
  readings: DailyReportReading[];
  onAdd: (slot: ReadingSlot) => void;
  onEdit: (reading: DailyReportReading) => void;
  onDelete: (reading: DailyReportReading) => void;
}

/** Always four rows, one per time slot, so a missing reading is obvious and one tap away. */
export function DailyReadings({ title, readings, onAdd, onEdit, onDelete }: DailyReadingsProps) {
  return (
    <Card aria-labelledby="daily-readings-title" className="p-5 md:p-6">
      <h2 id="daily-readings-title" className="text-[21px] font-semibold md:text-[22px]">
        {title}
      </h2>
      <ul className="mt-3 divide-y divide-border">
        {READING_SLOTS.map(({ slot, label }) => {
          const reading = readings.find((item) => item.timeSlot === slot);
          const Icon = SLOT_ICONS[slot];
          return (
            <li key={slot} className="flex min-h-[68px] items-center gap-3 py-2.5 sm:gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
                <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>

              {reading ? (
                <>
                  <span className="flex shrink-0 items-baseline gap-1 whitespace-nowrap">
                    <span className="text-[22px] leading-none font-semibold tabular-nums">
                      {reading.value}
                    </span>
                    <span className="text-[13px] text-muted-foreground">mg/dl</span>
                  </span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Actions for ${label} reading`}
                        className="-mr-1.5"
                      >
                        <EllipsisVertical className="text-muted-foreground" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onSelect={() => onEdit(reading)}>
                        <Pencil aria-hidden="true" />
                        Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem destructive onSelect={() => onDelete(reading)}>
                        <Trash2 aria-hidden="true" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onAdd(slot)}
                  aria-label={`Add ${label} reading`}
                >
                  <Plus aria-hidden="true" />
                  Add reading
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
