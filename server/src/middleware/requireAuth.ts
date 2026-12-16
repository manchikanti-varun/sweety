import type { RequestHandler } from 'express';
import { AUTH_COOKIE_NAME } from '../utils/authCookie.js';
import { findUserById, verifyAuthToken, type AuthUser } from '../services/auth.service.js';
import { AppError } from '../utils/AppError.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Identifies the caller from the signed cookie only. The user is looked up in
 * the database on every request, so a deleted account loses access immediately.
 */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const token: unknown = req.cookies?.[AUTH_COOKIE_NAME];
  const userId = typeof token === 'string' ? verifyAuthToken(token) : null;
  if (!userId || !UUID.test(userId)) {
    throw AppError.unauthorized();
  }

  const user = await findUserById(userId);
  if (!user) {
    throw AppError.unauthorized();
  }

  req.user = user;
  next();
};
