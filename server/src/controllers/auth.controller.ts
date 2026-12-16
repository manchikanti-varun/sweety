import type { Request, RequestHandler, Response } from 'express';
import { loginUser, registerUser, signAuthToken, type AuthUser } from '../services/auth.service.js';
import { AppError } from '../utils/AppError.js';
import { clearAuthCookie, setAuthCookie } from '../utils/authCookie.js';
import { loginSchema, registerSchema } from '../validators/auth.validators.js';

// Explicit field list: nothing else on the user object can leak into a response.
const toUserResponse = ({ id, name, email, createdAt }: AuthUser) => ({
  id,
  name,
  email,
  createdAt,
});

function startSession(res: Response, user: AuthUser, status: number): void {
  setAuthCookie(res, signAuthToken(user.id));
  res.status(status).json({ success: true, data: { user: toUserResponse(user) } });
}

export const register: RequestHandler = async (req, res) => {
  const user = await registerUser(registerSchema.parse(req.body));
  startSession(res, user, 201);
};

export const login: RequestHandler = async (req, res) => {
  const user = await loginUser(loginSchema.parse(req.body));
  startSession(res, user, 200);
};

export const me = (req: Request, res: Response): void => {
  if (!req.user) throw AppError.unauthorized();
  res.json({ success: true, data: { user: toUserResponse(req.user) } });
};

export const logout: RequestHandler = (_req, res) => {
  clearAuthCookie(res);
  res.json({ success: true, message: 'Logged out successfully' });
};
