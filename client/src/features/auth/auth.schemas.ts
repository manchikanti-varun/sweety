import { z } from 'zod';

// Same rules as the server (server/src/validators/auth.validators.ts), with
// friendlier messages. Passwords are never trimmed or changed.
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores anything after 72 bytes

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Please enter your email address.')
  .max(254, 'Please enter a valid email address.')
  .pipe(z.email('Please enter a valid email address.'));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Please enter your password.'),
});

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Please enter your full name.')
      .min(2, 'Name must be at least 2 characters.')
      .max(100, 'Name must be at most 100 characters.'),
    email,
    password: z
      .string()
      .min(1, 'Please enter a password.')
      .refine((value) => value.trim().length > 0, 'Password cannot be only spaces.')
      .refine((value) => value.length >= 8, 'Password must be at least 8 characters.')
      .refine(
        (value) => new TextEncoder().encode(value).length <= MAX_PASSWORD_BYTES,
        'Password is too long. Use at most 72 bytes.',
      ),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export type LoginFormInput = z.input<typeof loginSchema>;
export type LoginValues = z.output<typeof loginSchema>;
export type RegisterFormInput = z.input<typeof registerSchema>;
export type RegisterValues = z.output<typeof registerSchema>;
