import { CircleCheck, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ReadingActionsMenu } from '@/features/readings/ReadingActionsMenu';
import { SLOT_ICONS } from '@/features/readings/slotIcons';
import { MAX_READINGS_PER_DAY, READING_SLOTS } from '@/lib/readings';
import type { DailyReportReading, ReadingSlot } from '@/types/api';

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
                  <ReadingActionsMenu
                    label={`${label} reading`}
                    onEdit={() => onEdit(reading)}
                    onDelete={() => onDelete(reading)}
                  />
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
      {readings.length >= MAX_READINGS_PER_DAY && (
        <p className="mt-3 flex items-center gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm font-medium text-success">
          <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
          All {MAX_READINGS_PER_DAY} readings recorded for this day.
        </p>
      )}
    </Card>
  );
}
