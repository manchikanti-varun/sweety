import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load server/.env regardless of the directory the process was started from.
// The path is the same from src/config and dist/config. Real environment
// variables always win over the file.
dotenv.config({
  path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env'),
  quiet: true,
});

const PLACEHOLDER_SECRET_PREFIX = 'replace_with';

const booleanFromString = z.enum(['true', 'false']).transform((value) => value === 'true');

const isValidTimezone = (tz: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5001),
    DATABASE_URL: z
      .string()
      .min(1, 'DATABASE_URL is required')
      .refine((value) => /^postgres(ql)?:\/\//.test(value), {
        message: 'DATABASE_URL must start with postgres:// or postgresql://',
      }),
    DATABASE_SSL: booleanFromString.default(false),
    CLIENT_URL: z.url(),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    // A whole number plus a unit: 30m, 12h, 1d. Also sets the cookie lifetime.
    JWT_EXPIRES_IN: z
      .string()
      .regex(/^[1-9]\d*[mhd]$/, 'JWT_EXPIRES_IN must look like 30m, 12h or 1d')
      .default('1d'),
    // Use "none" only when the frontend and API are on different sites (requires HTTPS).
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    // Send the session cookie over HTTPS only. Defaults to true in production. Set false
    // only for a production build served over plain http://localhost (local Docker).
    COOKIE_SECURE: booleanFromString.optional(),
    // Number of reverse proxies in front of the API (1 behind Nginx). 0 ignores
    // X-Forwarded-For entirely, so clients cannot fake their IP for the rate limiter.
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
    // Maximum register/login requests per IP in a 15 minute window.
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
    APP_TIMEZONE: z
      .string()
      .default('Asia/Kolkata')
      .refine(isValidTimezone, { message: 'APP_TIMEZONE must be a valid IANA timezone' }),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
  })
  .superRefine((value, ctx) => {
    const secure = value.COOKIE_SECURE ?? value.NODE_ENV === 'production';
    if (value.COOKIE_SAME_SITE === 'none' && !secure) {
      ctx.addIssue({
        code: 'custom',
        path: ['COOKIE_SAME_SITE'],
        message: 'COOKIE_SAME_SITE=none requires secure cookies (production or COOKIE_SECURE=true)',
      });
    }
    if (value.NODE_ENV === 'production' && value.JWT_SECRET.startsWith(PLACEHOLDER_SECRET_PREFIX)) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET must not be the placeholder value in production',
      });
    }
  })
  .transform((value) => ({
    ...value,
    COOKIE_SECURE: value.COOKIE_SECURE ?? value.NODE_ENV === 'production',
  }));

const SECONDS_PER_UNIT = { m: 60, h: 3600, d: 86_400 } as const;

export type Env = z.infer<typeof envSchema>;

/** Converts a validated JWT_EXPIRES_IN such as "1d" into seconds. */
export function expiresInToSeconds(value: string): number {
  const unit = value.slice(-1) as keyof typeof SECONDS_PER_UNIT;
  return Number(value.slice(0, -1)) * SECONDS_PER_UNIT[unit];
}

/**
 * Validates raw environment variables. Messages name the offending variables
 * but never include their values, so secrets cannot leak into logs.
 */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return result.data;
}

export const env: Env = parseEnv(process.env);
