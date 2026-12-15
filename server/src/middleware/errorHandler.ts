import type { ErrorRequestHandler, RequestHandler } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';

interface ErrorBody {
  success: false;
  error: { code: string; message: string; details?: unknown };
}

const PG_UNIQUE_VIOLATION = '23505';

const hasProp = <K extends string>(value: unknown, key: K): value is Record<K, unknown> =>
  typeof value === 'object' && value !== null && key in value;

/** Responds 404 for any request no route handled. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(AppError.notFound(`Route ${req.method} ${req.path} not found`));
};

function toAppError(error: unknown): AppError | null {
  if (error instanceof AppError) return error;

  if (error instanceof z.ZodError) {
    return new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', {
      issues: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  // Malformed JSON and oversized bodies from express.json(), and other http-errors.
  if (hasProp(error, 'status') && typeof error.status === 'number') {
    const status = error.status;
    if (status >= 400 && status < 500) {
      if (hasProp(error, 'type') && error.type === 'entity.parse.failed') {
        return new AppError(400, 'INVALID_JSON', 'Request body is not valid JSON');
      }
      if (status === 413)
        return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
      return new AppError(status, 'BAD_REQUEST', 'Bad request');
    }
  }

  // Safety net for constraint races that slipped past application checks.
  if (hasProp(error, 'code') && error.code === PG_UNIQUE_VIOLATION) {
    return AppError.conflict('Resource already exists');
  }

  return null;
}

/** Central error handler. Unexpected errors are logged in full but never leaked to the client. */
export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const appError = toAppError(error);

  if (appError) {
    const body: ErrorBody = {
      success: false,
      error: { code: appError.code, message: appError.message },
    };
    if (appError.details !== undefined) body.error.details = appError.details;
    res.status(appError.statusCode).json(body);
    return;
  }

  logger.error({ err: error, method: req.method, url: req.originalUrl }, 'Unhandled error');
  const body: ErrorBody = {
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message:
        env.NODE_ENV === 'production'
          ? 'Something went wrong'
          : String((error as Error)?.message ?? error),
    },
  };
  res.status(500).json(body);
};
