import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { fieldClassName, Input, Label } from '@/components/ui/input';
import { todayISO } from '@/lib/dates';
import { READING_SLOTS } from '@/lib/readings';

export interface FilterValues {
  startDate: string;
  endDate: string;
  timeSlot: string;
}

interface ReadingFiltersProps {
  values: FilterValues;
  onChange: (values: FilterValues) => void;
  onClear: () => void;
  rangeError: string | null;
}

export function ReadingFilters({ values, onChange, onClear, rangeError }: ReadingFiltersProps) {
  const today = todayISO();
  const hasFilters = Boolean(values.startDate || values.endDate || values.timeSlot);

  return (
    <Card aria-label="Filters" className="p-5 md:p-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr_auto] lg:items-end">
        <div className="grid gap-1.5">
          <Label htmlFor="filter-start">From</Label>
          <Input
            id="filter-start"
            type="date"
            min="1900-01-01"
            max={today}
            value={values.startDate}
            aria-invalid={Boolean(rangeError)}
            aria-describedby={rangeError ? 'filter-range-error' : undefined}
            onChange={(event) => onChange({ ...values, startDate: event.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="filter-end">To</Label>
          <Input
            id="filter-end"
            type="date"
            min="1900-01-01"
            max={today}
            value={values.endDate}
            aria-invalid={Boolean(rangeError)}
            aria-describedby={rangeError ? 'filter-range-error' : undefined}
            onChange={(event) => onChange({ ...values, endDate: event.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="filter-slot">Time slot</Label>
          <select
            id="filter-slot"
            className={fieldClassName}
            value={values.timeSlot}
            onChange={(event) => onChange({ ...values, timeSlot: event.target.value })}
          >
            <option value="">All slots</option>
            {READING_SLOTS.map(({ slot, label }) => (
              <option key={slot} value={slot}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <Button variant="secondary" onClick={onClear} disabled={!hasFilters}>
          <X aria-hidden="true" />
          Clear filters
        </Button>
      </div>
      {rangeError && (
        <p
          id="filter-range-error"
          role="alert"
          className="mt-3 text-[13px] font-medium text-destructive"
        >
          {rangeError}
        </p>
      )}
    </Card>
  );
}
