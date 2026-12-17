import { api, ApiError } from '@/lib/api';
import type { User } from '@/types/api';
import type { LoginValues, RegisterValues } from './auth.schemas';

interface UserResponse {
  success: true;
  data: { user: User };
}

/** The signed-in user, or null when there is no valid session (401). Other failures throw. */
export async function fetchCurrentUser(): Promise<User | null> {
  try {
    const { data } = await api.get<UserResponse>('/auth/me');
    return data.data.user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function login(values: LoginValues): Promise<User> {
  const { data } = await api.post<UserResponse>('/auth/login', values);
  return data.data.user;
}

// confirmPassword is a form-only field and is never sent.
export async function register({ name, email, password }: RegisterValues): Promise<User> {
  const { data } = await api.post<UserResponse>('/auth/register', { name, email, password });
  return data.data.user;
}

export async function logout(): Promise<void> {
  await api.post('/auth/logout');
}
