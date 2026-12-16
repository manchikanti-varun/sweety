import { z } from 'zod';

// bcrypt only uses the first 72 bytes of a password. Longer ones are rejected
// instead of being silently truncated. Bytes, not characters: "€" is 3 bytes.
const BCRYPT_MAX_PASSWORD_BYTES = 72;

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));

const passwordWithinBcryptLimit = (value: string) =>
  Buffer.byteLength(value, 'utf8') <= BCRYPT_MAX_PASSWORD_BYTES;

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
  email,
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .refine(passwordWithinBcryptLimit, 'Password must be at most 72 bytes'),
});

export const loginSchema = z.object({
  email,
  password: z
    .string()
    .min(1, 'Password is required')
    .refine(passwordWithinBcryptLimit, 'Invalid password'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
