import { screen, within } from '@testing-library/react';
import { mockApi, renderApp, signedOut, userReply } from './utils';

describe('App layout and routing (signed in)', () => {
  beforeEach(() => {
    mockApi({ 'GET /auth/me': () => userReply() });
  });

  it('greets the real user and shows honest empty states until readings are connected', async () => {
    renderApp('/');
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /^Good (morning|afternoon|evening), Varun$/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Reading entry is not connected yet/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '0 of 4 readings recorded' })).toBeInTheDocument();
    expect(screen.getByText('No readings in this period')).toBeInTheDocument();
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
    expect(screen.getByRole('heading', { level: 2, name: "Today's readings" })).toBeInTheDocument();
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
