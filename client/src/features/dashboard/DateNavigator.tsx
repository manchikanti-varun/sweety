import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatLongDate, isISODate, shiftISODate } from '@/lib/dates';

interface DateNavigatorProps {
  date: string;
  /** Latest selectable date (today). The next-day control stops here. */
  maxDate: string;
  onChange: (date: string) => void;
}

const MIN_DATE = '1900-01-01';

export function DateNavigator({ date, maxDate, onChange }: DateNavigatorProps) {
  // The calendar button swaps the date text for a real date input. It is visible
  // and focused, so it works with the keyboard as well as the mouse.
  const [picking, setPicking] = useState(false);
  // Only a pointer click opens the browser's calendar popup. From the keyboard the
  // popup would capture the keys, so the field opens ready for typing instead.
  const openPopup = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const atLatest = date >= maxDate;

  return (
    <div className="flex flex-wrap items-center gap-1">
      <Button
        ref={buttonRef}
        variant="ghost"
        size="icon-sm"
        className="-ml-2 text-primary"
        aria-label="Choose a date"
        aria-expanded={picking}
        onClick={(event) => {
          openPopup.current = event.detail > 0;
          setPicking((open) => !open);
        }}
      >
        <CalendarDays aria-hidden="true" />
      </Button>

      {picking ? (
        <Input
          type="date"
          aria-label="Date"
          autoFocus
          className="h-9 w-auto"
          defaultValue={date}
          min={MIN_DATE}
          max={maxDate}
          ref={(input) => {
            if (!input || !openPopup.current) return;
            openPopup.current = false;
            try {
              input.showPicker?.();
            } catch {
              // Some browsers refuse; the focused field still works.
            }
          }}
          onChange={(event) => {
            const next = event.target.value;
            if (isISODate(next) && next >= MIN_DATE && next <= maxDate) onChange(next);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' || event.key === 'Enter') {
              event.preventDefault();
              setPicking(false);
              buttonRef.current?.focus();
            }
          }}
          onBlur={() => setPicking(false)}
        />
      ) : (
        <time dateTime={date} className="text-[15px] font-medium text-foreground">
          {formatLongDate(date)}
        </time>
      )}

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
