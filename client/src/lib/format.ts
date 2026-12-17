const EM_DASH = '—';

/** Whole-number glucose value, or an em dash when there is no reading. Never shows 0 for missing data. */
export const formatGlucose = (value: number | null) => (value === null ? EM_DASH : String(value));

/** Averages always show one decimal place: 144 becomes "144.0". */
export const formatAverage = (value: number | null) =>
  value === null ? EM_DASH : value.toFixed(1);

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : [parts[0]];
  return letters.map((part) => part?.[0]?.toUpperCase() ?? '').join('');
}

export const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? '';
