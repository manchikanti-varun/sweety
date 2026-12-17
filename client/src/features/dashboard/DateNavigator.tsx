import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatLongDate, shiftISODate } from '@/lib/dates';

interface DateNavigatorProps {
  date: string;
  /** Latest selectable date (today). The next-day control stops here. */
  maxDate: string;
  onChange: (date: string) => void;
}

export function DateNavigator({ date, maxDate, onChange }: DateNavigatorProps) {
  const atLatest = date >= maxDate;
  return (
    <div className="flex items-center gap-1">
      <CalendarDays className="mr-1.5 size-[18px] text-primary" aria-hidden="true" />
      <time dateTime={date} className="text-[15px] font-medium text-foreground">
        {formatLongDate(date)}
      </time>
      <Button
        variant="ghost"
        size="icon-sm"
        className="ml-1"
        aria-label="Previous day"
        onClick={() => onChange(shiftISODate(date, -1))}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Next day"
        disabled={atLatest}
        onClick={() => onChange(shiftISODate(date, 1))}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}
