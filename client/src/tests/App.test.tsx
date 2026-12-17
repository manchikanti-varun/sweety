import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '@/App';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('App layout and routing', () => {
  it('shows the overview with a greeting, the daily summary and a clear preview notice', () => {
    renderAt('/');
    expect(
      screen.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening), Varun$/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: "Today's readings" })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Glucose trend' })).toBeInTheDocument();
    expect(screen.getByText(/Nothing here is real patient data/)).toBeInTheDocument();
  });

  it.each([
    ['/', 'Overview', 'Overview'],
    ['/dashboard', 'Overview', 'Overview'],
    ['/history', 'Reading history', 'History'],
    ['/reports', 'Reports', 'Reports'],
  ])('marks the active page at %s in both navigations', (path, desktopLabel, mobileLabel) => {
    renderAt(path);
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

  it('renders the auth layout and a not found page', () => {
    renderAt('/login');
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });

  it('shows a not found page for unknown routes', () => {
    renderAt('/no-such-page');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to overview' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });

  it('never selects a future date from the URL', () => {
    renderAt('/dashboard?date=2999-01-01');
    expect(screen.getByRole('button', { name: 'Next day' })).toBeDisabled();
    expect(screen.getByRole('heading', { level: 2, name: "Today's readings" })).toBeInTheDocument();
  });
});
