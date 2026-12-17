import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { MemoryRouter, useLocation } from 'react-router';
import { Toaster } from 'sonner';
import App from '@/App';
import { api } from '@/lib/api';
import type { User } from '@/types/api';

export const testUser: User = {
  id: '6de80b93-8352-41f1-9607-fdf721fd765a',
  name: 'Varun Manchikanti',
  email: 'varun@example.com',
  createdAt: '2026-01-01T00:00:00.000Z',
};

export type Reply = { status: number; body?: unknown } | 'network';
type Params = Record<string, string | number>;
type Handler = (body: unknown, params: Params) => Reply | Promise<Reply>;

export const ok = (body: unknown): Reply => ({ status: 200, body });
export const fail = (status: number, code: string, message: string, details?: unknown): Reply => ({
  status,
  body: { success: false, error: { code, message, ...(details ? { details } : {}) } },
});
export const userReply = (user: User = testUser) => ok({ success: true, data: { user } });
export const signedOut = () => fail(401, 'UNAUTHORIZED', 'Authentication required');

/**
 * Replaces the network layer of the real `api` client, so requests still go
 * through its interceptors and error mapping. Routes are keyed "METHOD /path".
 */
export function mockApi(routes: Record<string, Handler>) {
  const calls: { route: string; body: unknown; params: Params }[] = [];
  api.defaults.adapter = async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
    const route = `${config.method?.toUpperCase()} ${config.url}`;
    const body: unknown = typeof config.data === 'string' ? JSON.parse(config.data) : undefined;
    const params = (config.params ?? {}) as Params;
    calls.push({ route, body, params });

    const reply = (await routes[route]?.(body, params)) ?? fail(404, 'NOT_FOUND', 'Not found');
    if (reply === 'network') throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
    const response = {
      data: reply.body,
      status: reply.status,
      statusText: '',
      headers: {},
      config,
    };
    if (reply.status >= 400) {
      throw new AxiosError('Request failed', AxiosError.ERR_BAD_REQUEST, config, null, response);
    }
    return response;
  };
  return {
    calls,
    routes,
    callsTo: (route: string) => calls.filter((call) => call.route === route),
  };
}

function CurrentPath() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

export function renderApp(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <App />
        <CurrentPath />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { queryClient };
}

/** A /api/reports/daily response with the same summary rules as the server. */
export function dailyReply(
  date: string,
  readings: { id: string; timeSlot: string; value: number }[],
): Reply {
  const values = readings.map((reading) => reading.value);
  const average = values.length
    ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
    : null;
  return ok({
    success: true,
    data: {
      reportType: 'DAILY',
      selectedDate: date,
      startDate: date,
      endDate: date,
      summary: {
        highest: values.length ? Math.max(...values) : null,
        lowest: values.length ? Math.min(...values) : null,
        average,
        count: values.length,
      },
      readings: readings.map((reading) => ({ ...reading, date })),
    },
  });
}
