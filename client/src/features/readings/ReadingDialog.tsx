import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Loader2, RotateCw } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormAlert, FormField } from '@/components/common/FormField';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { formatLongDate, isISODate, todayISO } from '@/lib/dates';
import { showServerErrors } from '@/lib/formErrors';
import {
  DAILY_LIMIT_MESSAGE,
  isReadingSlot,
  MAX_READINGS_PER_DAY,
  READING_SLOTS,
  slotTakenMessage,
} from '@/lib/readings';
import { cn } from '@/lib/utils';
import type { DailyReportReading, ReadingSlot } from '@/types/api';
import {
  readingFormSchema,
  type ReadingFormInput,
  type ReadingFormValues,
} from './readings.schemas';
import { SLOT_ICONS } from './slotIcons';
import { useDailyReport, useRefreshAfterConflict, useSaveReading } from './useReadings';

export type ReadingDialogState =
  | { mode: 'create'; date: string; slot?: ReadingSlot }
  | { mode: 'edit'; reading: DailyReportReading };

interface ReadingDialogProps {
  state: ReadingDialogState | null;
  onClose: () => void;
}

/** Add and edit share one dialog and one form. */
export function ReadingDialog({ state, onClose }: ReadingDialogProps) {
  const editing = state?.mode === 'edit';
  // Jump straight to the value when date and slot are already known, but only with a
  // mouse or trackpad: on phones that would pop the keyboard over the slot choices.
  const focusValue = Boolean(state && (editing || (state.mode === 'create' && state.slot)));
  // The dialog is opened by plain buttons and menu items rather than a Radix trigger,
  // so it records what had focus and gives focus back to it when it closes.
  const returnFocusTo = useRef<HTMLElement | null>(null);

  return (
    <Dialog open={state !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby="reading-dialog-description"
        onOpenAutoFocus={(event) => {
          returnFocusTo.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
          const valueInput = (event.currentTarget as HTMLElement).querySelector<HTMLInputElement>(
            '#reading-value',
          );
          if (focusValue && valueInput && window.matchMedia?.('(pointer: fine)').matches) {
            event.preventDefault();
            valueInput.focus();
          }
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          // After a save the "Add reading" button may have been replaced by the new value.
          if (returnFocusTo.current?.isConnected) returnFocusTo.current.focus();
        }}
      >
        <DialogTitle>{editing ? 'Edit reading' : 'Add reading'}</DialogTitle>
        <DialogDescription id="reading-dialog-description" className="mt-1">
          {editing
            ? 'Change the date, time slot or value.'
            : 'Record one glucose value for a time slot.'}
        </DialogDescription>
        {/* A new key per opening gives every dialog a fresh form. */}
        {state && <ReadingForm key={JSON.stringify(state)} state={state} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ReadingForm({ state, onDone }: { state: ReadingDialogState; onDone: () => void }) {
  const original = state.mode === 'edit' ? state.reading : null;
  const today = todayISO();
  const save = useSaveReading();
  const refreshAfterConflict = useRefreshAfterConflict();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm<ReadingFormInput, unknown, ReadingFormValues>({
    resolver: zodResolver(readingFormSchema),
    defaultValues: original
      ? { date: original.date, timeSlot: original.timeSlot, value: String(original.value) }
      : {
          date: state.mode === 'create' ? state.date : today,
          timeSlot: state.mode === 'create' ? (state.slot ?? '') : '',
          value: '',
        },
  });

  const date = useWatch({ control, name: 'date' });
  const selectedSlot = useWatch({ control, name: 'timeSlot' });
  const dateIsUsable = isISODate(date) && date <= today;

  // Which slots are free is read for the date in the form, not the dashboard's date.
  // React Query keys this by date, so a slow answer for an earlier date can never be
  // shown for a later one.
  const availability = useDailyReport(date, { enabled: dateIsUsable });
  const taken = new Map(
    (availability.data?.readings ?? [])
      .filter((reading) => reading.id !== original?.id) // a reading never blocks itself
      .map((reading) => [reading.timeSlot, reading.value]),
  );
  const checking = dateIsUsable && availability.isPending;
  const dayIsFull = dateIsUsable && availability.isSuccess && taken.size >= MAX_READINGS_PER_DAY;
  const selectedIsTaken = isReadingSlot(selectedSlot) && taken.has(selectedSlot);
  const slotError =
    selectedIsTaken && !dayIsFull ? slotTakenMessage(selectedSlot) : errors.timeSlot?.message;

  const onSubmit = (values: ReadingFormValues) => {
    if (save.isPending || checking || dayIsFull) return;
    if (taken.has(values.timeSlot)) {
      setError('timeSlot', { message: slotTakenMessage(values.timeSlot) });
      return;
    }
    setFormError(null);
    save.mutate(
      { id: original?.id, input: values },
      {
        onSuccess: () => {
          if (!original) toast.success('Reading added.');
          else if (values.date !== original.date)
            toast.success(`Reading moved to ${formatLongDate(values.date)}.`);
          else toast.success('Reading updated.');
          onDone();
        },
        onError: (error) => {
          if (
            error instanceof ApiError &&
            ['READING_SLOT_EXISTS', 'DAILY_LIMIT_REACHED', 'READING_NOT_FOUND'].includes(error.code)
          ) {
            // Someone (another tab, another device) changed this day. Show the server's answer and refresh.
            void refreshAfterConflict();
            setFormError(
              error.code === 'READING_NOT_FOUND'
                ? 'This reading no longer exists. It may have been deleted.'
                : error.message,
            );
            return;
          }
          setFormError(showServerErrors(error, ['date', 'timeSlot', 'value'], setError));
        },
      },
    );
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-5">
      <FormField id="reading-date" label="Date" error={errors.date?.message}>
        {(control) => (
          <Input {...control} {...register('date')} type="date" max={today} min="1900-01-01" />
        )}
      </FormField>

      <fieldset
        aria-describedby={slotError ? 'reading-slot-error' : undefined}
        aria-busy={checking}
      >
        <legend className="mb-1.5 text-sm font-semibold">Time slot</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {READING_SLOTS.map(({ slot, label }) => {
            const Icon = SLOT_ICONS[slot];
            const takenValue = taken.get(slot);
            const isTaken = takenValue !== undefined;
            const isOwnSlot = original?.timeSlot === slot && original.date === date;
            return (
              <label
                key={slot}
                className={cn(
                  'relative flex min-h-[72px] cursor-pointer flex-col justify-center gap-0.5 rounded-xl border border-input bg-card p-3 transition-colors',
                  'has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
                  isTaken && 'cursor-not-allowed border-border bg-muted',
                )}
              >
                <input
                  type="radio"
                  value={slot}
                  disabled={isTaken}
                  className="sr-only"
                  {...register('timeSlot')}
                />
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <Icon
                    className={cn(
                      'size-4 shrink-0',
                      isTaken ? 'text-muted-foreground' : 'text-primary',
                    )}
                    aria-hidden="true"
                  />
                  <span className={cn(isTaken && 'text-muted-foreground')}>{label}</span>
                </span>
                <span className="text-[13px] text-muted-foreground">
                  {isTaken
                    ? `Recorded · ${takenValue} mg/dl`
                    : isOwnSlot
                      ? 'This reading'
                      : 'Available'}
                </span>
                {selectedSlot === slot && !isTaken && (
                  <Check
                    className="absolute top-2.5 right-2.5 size-4 text-primary"
                    aria-hidden="true"
                  />
                )}
              </label>
            );
          })}
        </div>
        {checking && (
          <p role="status" className="mt-2 text-[13px] text-muted-foreground">
            Checking which time slots are free…
          </p>
        )}
        {availability.isError && (
          <p
            role="alert"
            className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-destructive"
          >
            We couldn&apos;t check this date&apos;s readings.
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void availability.refetch()}
            >
              <RotateCw aria-hidden="true" />
              Try again
            </Button>
          </p>
        )}
        {slotError && (
          <p id="reading-slot-error" className="mt-2 text-[13px] font-medium text-destructive">
            {slotError}
          </p>
        )}
      </fieldset>

      <FormField id="reading-value" label="Glucose value" error={errors.value?.message}>
        {(control) => (
          <div className="relative">
            <Input
              {...control}
              {...register('value')}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              enterKeyHint="done"
              placeholder="120"
              className="pr-16 text-lg tabular-nums"
            />
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
              mg/dl
            </span>
          </div>
        )}
      </FormField>

      <FormAlert message={dayIsFull ? DAILY_LIMIT_MESSAGE : formError} />

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button
          type="submit"
          disabled={save.isPending || checking || dayIsFull || availability.isError}
        >
          {save.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {save.isPending ? 'Saving…' : original ? 'Save changes' : 'Save reading'}
        </Button>
      </div>
    </form>
  );
}
