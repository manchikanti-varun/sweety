import { pino } from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'sweety-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.password_hash',
      '*.passwordHash',
      '*.token',
      '*.jwt',
      '*.secret',
      'DATABASE_URL',
      'JWT_SECRET',
    ],
    censor: '[REDACTED]',
  },
});
