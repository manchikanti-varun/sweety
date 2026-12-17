import { format, parseISO } from 'date-fns';
import { READING_SLOTS } from '@/lib/readings';
import type { Reading } from '@/types/api';
import { ReadingActionsMenu } from './ReadingActionsMenu';
import { SLOT_ICONS } from './slotIcons';

interface ReadingHistoryListProps {
  readings: Reading[];
  onEdit: (reading: Reading) => void;
  onDelete: (reading: Reading) => void;
}

const formatDate = (date: string) => format(parseISO(date), 'd MMM yyyy');
const labelOf = (reading: Reading) =>
  READING_SLOTS.find((item) => item.slot === reading.timeSlot)?.label ?? '';

/** A table from md (768px) up, stacked rows on phones, so nothing scrolls sideways. */
export function ReadingHistoryList({ readings, onEdit, onDelete }: ReadingHistoryListProps) {
  return (
    <>
      <table className="hidden w-full text-left md:table">
        <thead className="border-b border-border text-sm text-muted-foreground">
          <tr>
            <th scope="col" className="px-6 py-3 font-semibold">
              Date
            </th>
            <th scope="col" className="px-6 py-3 font-semibold">
              Time slot
            </th>
            <th scope="col" className="px-6 py-3 font-semibold">
              Glucose value
            </th>
            <th scope="col" className="w-16 px-6 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {readings.map((reading) => {
            const Icon = SLOT_ICONS[reading.timeSlot];
            return (
              <tr key={reading.id}>
                <td className="px-6 py-3.5 font-medium whitespace-nowrap">
                  {formatDate(reading.date)}
                </td>
                <td className="px-6 py-3.5">
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className="size-[18px] text-primary"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    {labelOf(reading)}
                  </span>
                </td>
                <td className="px-6 py-3.5 whitespace-nowrap">
                  <span className="text-lg font-semibold tabular-nums">{reading.value}</span>{' '}
                  <span className="text-[13px] text-muted-foreground">mg/dl</span>
                </td>
                <td className="px-6 py-2 text-right">
                  <ReadingActionsMenu
                    label={`${labelOf(reading)} reading on ${formatDate(reading.date)}`}
                    onEdit={() => onEdit(reading)}
                    onDelete={() => onDelete(reading)}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <ul className="divide-y divide-border md:hidden">
        {readings.map((reading) => {
          const Icon = SLOT_ICONS[reading.timeSlot];
          return (
            <li key={reading.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
                <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{labelOf(reading)}</span>
                <span className="block text-sm text-muted-foreground">
                  {formatDate(reading.date)}
                </span>
              </span>
              <span className="shrink-0 whitespace-nowrap">
                <span className="text-lg font-semibold tabular-nums">{reading.value}</span>{' '}
                <span className="text-[13px] text-muted-foreground">mg/dl</span>
              </span>
              <ReadingActionsMenu
                label={`${labelOf(reading)} reading on ${formatDate(reading.date)}`}
                onEdit={() => onEdit(reading)}
                onDelete={() => onDelete(reading)}
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}
