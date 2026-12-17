import axios, { isAxiosError } from 'axios';

/**
 * Shared HTTP client. The session lives in an HTTP-only cookie that the browser
 * attaches by itself (withCredentials). JavaScript never sees or stores the token.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:5001/api',
  withCredentials: true,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

/** A safe, user-facing error. Never contains stack traces, SQL or request bodies. */
export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 when the server could not be reached. */
    readonly status: number,
    readonly code: string,
    /** Field messages from VALIDATION_ERROR responses, keyed by field name. */
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: { issues?: { path: string; message: string }[] };
  };
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (!isAxiosError<ErrorBody>(error)) {
    return new ApiError('Something went wrong. Please try again.', 0, 'UNKNOWN');
  }
  if (!error.response) {
    return new ApiError(
      "We couldn't reach Sweety. Check your connection and try again.",
      0,
      'NETWORK_ERROR',
    );
  }

  const { status, data } = error.response;
  if (status >= 500) {
    return new ApiError(
      'Something went wrong on our side. Please try again.',
      status,
      'SERVER_ERROR',
    );
  }

  const fieldErrors: Record<string, string> = {};
  for (const issue of data?.error?.details?.issues ?? []) {
    fieldErrors[issue.path] ??= issue.message;
  }
  return new ApiError(
    data?.error?.message ?? 'Something went wrong. Please try again.',
    status,
    data?.error?.code ?? 'UNKNOWN',
    fieldErrors,
  );
}

let onSessionExpired: (() => void) | null = null;

/**
 * Registered once by the app. Every 401 is reported; the handler decides it only
 * means "session expired" when someone is signed in, so a wrong password on the
 * login form or the signed-out check on page load are never treated as expiry.
 */
export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

api.interceptors.response.use(undefined, (error: unknown) => {
  const apiError = toApiError(error);
  if (apiError.status === 401) onSessionExpired?.();
  return Promise.reject(apiError);
});
