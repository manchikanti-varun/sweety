import { screen, within } from '@testing-library/react';
import { dailyReply, mockApi, renderApp, signedOut, userReply } from './utils';

describe('App layout and routing (signed in)', () => {
  beforeEach(() => {
    mockApi({
      'GET /auth/me': () => userReply(),
      'GET /reports/daily': (_body, params) => dailyReply(String(params.date), []),
      'GET /reports/trends': (_body, params) => ({
        status: 200,
        body: {
          success: true,
          data: { period: params.period, startDate: params.date, endDate: params.date, points: [] },
        },
      }),
      'GET /readings': () => ({
        status: 200,
        body: {
          success: true,
          data: {
            readings: [],
            pagination: {
              page: 1,
              limit: 20,
              total: 0,
              totalPages: 0,
              hasNextPage: false,
              hasPreviousPage: false,
            },
          },
        },
      }),
    });
  });

  it('greets the real user and shows an empty day without invented values', async () => {
    renderApp('/');
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /^Good (morning|afternoon|evening), Varun$/,
      }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('img', { name: '0 of 4 readings recorded' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Add .* reading$/ })).toHaveLength(4);
    expect(screen.queryByText(/not connected|sample readings/)).not.toBeInTheDocument();
    expect(await screen.findByText('No readings for this period.')).toBeInTheDocument();
  });

  it.each([
    ['/', 'Overview', 'Overview'],
    ['/dashboard', 'Overview', 'Overview'],
    ['/history', 'Reading history', 'History'],
    ['/reports', 'Reports', 'Reports'],
  ])('marks the active page at %s in both navigations', async (path, desktopLabel, mobileLabel) => {
    renderApp(path);
    await screen.findByRole('button', { name: /Account menu/ });
    const [desktop, mobile] = screen.getAllByRole('navigation', { name: 'Main' });

    const desktopLinks = within(desktop!).getAllByRole('link');
    expect(desktopLinks.map((link) => link.textContent)).toEqual([
      'Overview',
      'Reading history',
      'Reports',
    ]);
    expect(
      desktopLinks
        .filter((link) => link.getAttribute('aria-current') === 'page')
        .map((l) => l.textContent),
    ).toEqual([desktopLabel]);

    const current = within(mobile!)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current.map((link) => link.textContent)).toEqual([mobileLabel]);
  });

  it('never selects a future date from the URL', async () => {
    renderApp('/dashboard?date=2999-01-01');
    expect(await screen.findByRole('button', { name: 'Next day' })).toBeDisabled();
    expect(
      await screen.findByRole('heading', { level: 2, name: "Today's readings" }),
    ).toBeInTheDocument();
  });

  it('shows a not found page for unknown routes', async () => {
    renderApp('/no-such-page');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to overview' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });
});

describe('App layout and routing (signed out)', () => {
  it('shows the auth layout without the app navigation', async () => {
    mockApi({ 'GET /auth/me': signedOut });
    renderApp('/login');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome back' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });
});
