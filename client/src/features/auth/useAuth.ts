import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { setSessionExpiredHandler } from '@/lib/api';
import type { User } from '@/types/api';
import * as authApi from './auth.api';

/** The one place the signed-in user lives: the React Query cache under this key. */
export const AUTH_QUERY_KEY = ['auth', 'me'] as const;

export function useCurrentUser() {
  return useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: authApi.fetchCurrentUser,
    // The session only changes through login, register, logout or expiry, which all update
    // this cache directly, so there is no need to refetch in the background.
    staleTime: Infinity,
  });
}

/** Removes every cached query except the auth one (readings, reports, ...). */
async function removePrivateData(queryClient: QueryClient) {
  const isPrivate = {
    predicate: (query: { queryKey: readonly unknown[] }) => query.queryKey[0] !== 'auth',
  };
  await queryClient.cancelQueries(isPrivate);
  queryClient.removeQueries(isPrivate);
}

async function startSession(queryClient: QueryClient, user: User) {
  // Never let a previous user's cached data show up for the new one.
  await removePrivateData(queryClient);
  queryClient.setQueryData(AUTH_QUERY_KEY, user);
}

// After a successful login or registration the guest-only route notices the
// cached user and redirects, so these hooks do not navigate themselves.
export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.login,
    onSuccess: (user) => startSession(queryClient, user),
  });
}

export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.register,
    onSuccess: (user) => startSession(queryClient, user),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: authApi.logout,
    onSuccess: async () => {
      await removePrivateData(queryClient);
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      navigate('/login', { replace: true });
    },
    onError: (error) => {
      toast.error('Could not sign out', { description: error.message });
    },
  });
}

/** Signs the user out locally when any protected request answers 401. Mounted once, in AppRoutes. */
export function useSessionExpiryHandler() {
  const queryClient = useQueryClient();
  useEffect(() => {
    setSessionExpiredHandler(() => {
      // Several requests can fail together; only the first one, while still signed in, acts.
      if (!queryClient.getQueryData(AUTH_QUERY_KEY)) return;
      void removePrivateData(queryClient);
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      toast.error('Your session has expired. Please sign in again.', { id: 'session-expired' });
    });
    return () => setSessionExpiredHandler(null);
  }, [queryClient]);
}

/** Only internal app paths are allowed after login, so ?from=https://evil.example cannot redirect away. */
export function safeRedirectPath(from: unknown): string {
  if (
    typeof from !== 'string' ||
    !from.startsWith('/') ||
    from.startsWith('//') ||
    from.includes('\\')
  ) {
    return '/dashboard';
  }
  if (from.startsWith('/login') || from.startsWith('/register')) return '/dashboard';
  return from;
}
