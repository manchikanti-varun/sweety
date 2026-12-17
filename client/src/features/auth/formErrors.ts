import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '@/lib/api';

const withFullStop = (message: string) => (/[.!?]$/.test(message) ? message : `${message}.`);

/**
 * Shows a failed auth request on the form: backend field errors go next to their
 * fields, anything else becomes one form-level message. Returns that message (or null).
 */
export function showServerErrors<T extends FieldValues>(
  error: unknown,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
): string | null {
  const apiError =
    error instanceof ApiError
      ? error
      : new ApiError('Something went wrong. Please try again.', 0, 'UNKNOWN');

  const matched = fields.filter((field) => apiError.fieldErrors[field]);
  matched.forEach((field, index) =>
    setError(
      field,
      { message: withFullStop(apiError.fieldErrors[field]!) },
      { shouldFocus: index === 0 },
    ),
  );
  return matched.length > 0 ? null : withFullStop(apiError.message);
}
