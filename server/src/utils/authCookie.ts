import type { CookieOptions, Response } from 'express';
import { env } from '../config/env.js';
import { TOKEN_LIFETIME_SECONDS } from '../services/auth.service.js';

export const AUTH_COOKIE_NAME = 'sweety_token';

// httpOnly: page scripts (and so XSS) cannot read the token.
// secure: HTTPS only (COOKIE_SECURE, on by default in production). sameSite: stops the browser sending the
// cookie on cross-site requests, which is the main CSRF defence.
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: env.COOKIE_SAME_SITE,
  path: '/',
};

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, { ...cookieOptions, maxAge: TOKEN_LIFETIME_SECONDS * 1000 });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, cookieOptions);
}
