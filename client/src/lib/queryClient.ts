import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      // Our own changes refresh immediately because every mutation invalidates the
      // affected queries. This only stops the same data being re-fetched when another
      // component (for example the reading dialog) starts using it moments later.
      staleTime: 30_000,
    },
  },
});
