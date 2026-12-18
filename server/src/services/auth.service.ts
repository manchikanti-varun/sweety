import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { pool } from '../config/database.js';
import { env, expiresInToSeconds } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import type { LoginInput, RegisterInput } from '../validators/auth.validators.js';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  created_at: Date;
}

const PG_UNIQUE_VIOLATION = '23505';
const USER_COLUMNS = 'id, name, email, created_at';
export const TOKEN_LIFETIME_SECONDS = expiresInToSeconds(env.JWT_EXPIRES_IN);

// Compared against when the email is unknown, so a missing account takes about
// as long to reject as a wrong password and response time does not reveal which
// emails are registered.
const DUMMY_PASSWORD_HASH = '$2b$12$s7uNVqR093Th7jjqmCs8Ler0OVgrqIKwDGgo.jPKkOqfnHYdBgOWK';

const toAuthUser = (row: UserRow): AuthUser => ({
  id: row.id,
  name: row.name,
  email: row.email,
  createdAt: row.created_at,
});

/** bcrypt hash with the configured cost. Used by registration and the demo seed. */
export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
}

export async function registerUser({ name, email, password }: RegisterInput): Promise<AuthUser> {
  const passwordHash = await hashPassword(password);

  try {
    const { rows } = await pool.query<UserRow>(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING ${USER_COLUMNS}`,
      [name, email, passwordHash],
    );
    return toAuthUser(rows[0]!);
  } catch (error) {
    // The unique constraint, not a prior SELECT, decides: two simultaneous
    // registrations for one email cannot both succeed.
    if ((error as { code?: string }).code === PG_UNIQUE_VIOLATION) {
      throw AppError.conflict('An account with this email already exists');
    }
    throw error;
  }
}

export async function loginUser({ email, password }: LoginInput): Promise<AuthUser> {
  const { rows } = await pool.query<UserRow & { password_hash: string }>(
    `SELECT ${USER_COLUMNS}, password_hash FROM users WHERE email = $1`,
    [email],
  );
  const user = rows[0];

  const passwordMatches = await bcrypt.compare(
    password,
    user?.password_hash ?? DUMMY_PASSWORD_HASH,
  );
  if (!user || !passwordMatches) {
    throw AppError.unauthorized('Invalid email or password');
  }
  return toAuthUser(user);
}

export async function findUserById(id: string): Promise<AuthUser | null> {
  const { rows } = await pool.query<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [
    id,
  ]);
  return rows[0] ? toAuthUser(rows[0]) : null;
}

export function signAuthToken(userId: string): string {
  return jwt.sign({}, env.JWT_SECRET, {
    subject: userId,
    expiresIn: TOKEN_LIFETIME_SECONDS,
    algorithm: 'HS256',
  });
}

/** Returns the user id stored in a valid, unexpired token, or null. */
export function verifyAuthToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    return typeof payload === 'object' && typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}
