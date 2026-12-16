import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const trustedOrigin = new URL(env.CLIENT_URL).origin;

/**
 * Second CSRF defence next to SameSite. Browsers always send an Origin header on
 * cross-site POST requests, so a state-changing request from any other website is
 * rejected. Requests without Origin (curl, server-to-server) are not browser
 * cross-site requests and carry no ambient cookies from a victim's browser.
 */
export const requireTrustedOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get('Origin');
  if (!SAFE_METHODS.has(req.method) && origin !== undefined && origin !== trustedOrigin) {
    throw AppError.forbidden('Request origin is not allowed');
  }
  next();
};
