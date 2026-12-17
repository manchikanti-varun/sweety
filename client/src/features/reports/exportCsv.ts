import { fetchReadings } from '@/features/readings/readings.api';
import { READING_SLOTS, slotLabel } from '@/lib/readings';
import type { Reading } from '@/types/api';

const PAGE_SIZE = 100; // the largest page the API allows

export class ExportChangedError extends Error {
  constructor() {
    super('Your readings changed while exporting. Please try again.');
  }
}

/** Every reading in the inclusive range, page by page. Fails rather than returning a partial list. */
export async function fetchReadingsInRange(startDate: string, endDate: string): Promise<Reading[]> {
  const readings: Reading[] = [];
  let total = 0;
  let totalPages = 1;

  for (let page = 1; page <= totalPages; page += 1) {
    const result = await fetchReadings({ page, limit: PAGE_SIZE, startDate, endDate });
    if (page === 1) total = result.pagination.total;
    // A reading added or deleted between pages would shift the pages; start again instead.
    else if (result.pagination.total !== total) throw new ExportChangedError();
    totalPages = result.pagination.totalPages;
    readings.push(...result.readings);
  }

  const inRange = readings.every((reading) => reading.date >= startDate && reading.date <= endDate);
  const unique = new Set(readings.map((reading) => reading.id)).size === readings.length;
  if (readings.length !== total || !inRange || !unique) throw new ExportChangedError();
  return readings;
}

const slotOrder = (reading: Reading) =>
  READING_SLOTS.findIndex((item) => item.slot === reading.timeSlot);

/** RFC 4180: quote a field that contains a comma, quote or line break, and double any quotes. */
export const csvField = (value: string | number) => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** Oldest first, slots in the order they happen. Only date, slot and value: no ids or account details. */
export function readingsToCsv(readings: Reading[]): string {
  const rows = [...readings]
    .sort((a, b) => a.date.localeCompare(b.date) || slotOrder(a) - slotOrder(b))
    .map((reading) => [reading.date, slotLabel(reading.timeSlot), reading.value]);
  return (
    [['Date', 'Time Slot', 'Glucose (mg/dl)'], ...rows]
      .map((row) => row.map(csvField).join(','))
      .join('\r\n') + '\r\n'
  );
}

export const csvFileName = (startDate: string, endDate: string) =>
  startDate === endDate
    ? `sweety-readings-${startDate}.csv`
    : `sweety-readings-${startDate}-to-${endDate}.csv`;

/** Builds the file in the browser and saves it. */
export function downloadCsv(fileName: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before releasing the file from memory.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
