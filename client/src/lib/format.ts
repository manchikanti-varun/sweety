const EM_DASH = '—';

/** Whole-number glucose value, or an em dash when there is no reading. Never shows 0 for missing data. */
export const formatGlucose = (value: number | null) => (value === null ? EM_DASH : String(value));

/** Averages always show one decimal place: 144 becomes "144.0". */
export const formatAverage = (value: number | null) =>
  value === null ? EM_DASH : value.toFixed(1);

const nameParts = (name: string) => name.trim().split(/\s+/).filter(Boolean);

/** "Varun Manchikanti" -> "VM", "Varun" -> "V". Array.from keeps multi-byte letters whole. */
export function initialsOf(name: string): string {
  const parts = nameParts(name);
  if (parts.length === 0) return '?';
  const picked = parts.length > 1 ? [parts[0]!, parts[parts.length - 1]!] : [parts[0]!];
  return picked.map((part) => Array.from(part)[0]!.toLocaleUpperCase()).join('');
}

export const firstNameOf = (name: string) => nameParts(name)[0] ?? '';
