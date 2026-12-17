import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { formatLongDate, isISODate, shiftISODate } from '@/lib/dates';

interface DateNavigatorProps {
  date: string;
  /** Latest selectable date (today). The next-day control stops here. */
  maxDate: string;
  onChange: (date: string) => void;
}

export function DateNavigator({ date, maxDate, onChange }: DateNavigatorProps) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const atLatest = date >= maxDate;

  return (
    <div className="flex flex-wrap items-center gap-1">
      <Button
        variant="ghost"
        size="icon-sm"
        className="-ml-2 text-primary"
        aria-label="Choose a date"
        onClick={() => {
          const picker = pickerRef.current;
          if (picker?.showPicker) picker.showPicker();
          else picker?.focus();
        }}
      >
        <CalendarDays aria-hidden="true" />
      </Button>
      {/* The native picker opened by the button above. Keyboard users can also use the day buttons. */}
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        value={date}
        max={maxDate}
        min="1900-01-01"
        onChange={(event) => {
          const next = event.target.value;
          if (isISODate(next) && next <= maxDate) onChange(next);
        }}
      />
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
      {!atLatest && (
        <Button variant="secondary" size="sm" className="ml-1" onClick={() => onChange(maxDate)}>
          Today
        </Button>
      )}
    </div>
  );
}
