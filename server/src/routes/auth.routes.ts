import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { login, logout, me, register } from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { AppError } from '../utils/AppError.js';

const router = Router();

// Slows password guessing and mass account creation from one IP address.
const limitCredentialRequests = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(new AppError(429, 'TOO_MANY_REQUESTS', 'Too many attempts. Please try again later.'));
  },
});

router.post('/register', limitCredentialRequests, register);
router.post('/login', limitCredentialRequests, login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);

export default router;
