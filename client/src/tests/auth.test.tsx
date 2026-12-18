import { focusManager } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { safeRedirectPath } from '@/features/auth/useAuth';
import { api } from '@/lib/api';
import { firstNameOf, initialsOf } from '@/lib/format';
import { fail, mockApi, ok, renderApp, signedOut, testUser, userReply } from './utils';

const location = () => screen.getByTestId('location').textContent;

async function fillLogin(email: string, password: string) {
  const user = userEvent.setup();
  const emailInput = await screen.findByLabelText('Email address');
  if (email) await user.type(emailInput, email);
  if (password) await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  return user;
}

async function fillRegister(values: {
  name: string;
  email: string;
  password: string;
  confirm: string;
}) {
  const user = userEvent.setup();
  if (values.name) await user.type(await screen.findByLabelText('Full name'), values.name);
  if (values.email) await user.type(screen.getByLabelText('Email address'), values.email);
  if (values.password) await user.type(screen.getByLabelText('Password'), values.password);
  if (values.confirm) await user.type(screen.getByLabelText('Confirm password'), values.confirm);
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  return user;
}

describe('login', () => {
  it('validates the form before sending anything', async () => {
    const server = mockApi({ 'GET /auth/me': signedOut });
    renderApp('/login');
    const user = await fillLogin('', '');

    expect(await screen.findByText('Please enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Please enter your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Email address')).toHaveAccessibleDescription(
      'Please enter your email address.',
    );

    await user.type(screen.getByLabelText('Email address'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Please enter a valid email address.')).toBeInTheDocument();
    expect(server.callsTo('POST /auth/login')).toHaveLength(0);
  });

  it('signs in and returns to the protected page that was originally requested', async () => {
    const server = mockApi({ 'GET /auth/me': signedOut, 'POST /auth/login': () => userReply() });
    renderApp('/history');

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(location()).toBe('/login');
    await fillLogin('  Varun@Example.COM ', 'correct horse battery');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Reading history' }),
    ).toBeInTheDocument();
    expect(location()).toBe('/history');
    // Email normalized like the server does; the password is sent exactly as typed.
    expect(server.callsTo('POST /auth/login')[0]!.body).toEqual({
      email: 'varun@example.com',
      password: 'correct horse battery',
    });
    expect(
      screen.getByRole('button', { name: /Account menu for Varun Manchikanti/ }),
    ).toHaveTextContent('VMVarun');
  });

  it.each([
    [
      'wrong credentials',
      fail(401, 'UNAUTHORIZED', 'Invalid email or password'),
      'Invalid email or password.',
    ],
    [
      'rate limiting',
      fail(429, 'TOO_MANY_REQUESTS', 'Too many attempts. Please try again later.'),
      'Too many attempts. Please try again later.',
    ],
    [
      'a server error',
      fail(500, 'INTERNAL_SERVER_ERROR', 'relation "users" does not exist'),
      'Something went wrong on our side. Please try again.',
    ],
    [
      'no connection',
      'network' as const,
      "We couldn't reach Sweety. Check your connection and try again.",
    ],
  ])('shows one safe message for %s and keeps the email', async (_label, reply, message) => {
    mockApi({ 'GET /auth/me': signedOut, 'POST /auth/login': () => reply });
    renderApp('/login');
    await fillLogin('varun@example.com', 'wrong password');

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByText(/relation|does not exist/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toHaveValue('varun@example.com');
    expect(location()).toBe('/login');
    // A failed login is not an expired session.
    expect(screen.queryByText(/session has expired/)).not.toBeInTheDocument();
  });

  it('ignores a second submit while the first is still pending', async () => {
    let finishLogin!: () => void;
    const server = mockApi({
      'GET /auth/me': signedOut,
      'POST /auth/login': () =>
        new Promise((resolve) => (finishLogin = () => resolve(userReply()))),
    });
    renderApp('/login');
    const user = await fillLogin('varun@example.com', 'correct horse battery');

    expect(await screen.findByRole('button', { name: 'Signing in…' })).toBeDisabled();
    await user.type(screen.getByLabelText('Password'), '{Enter}');
    finishLogin();
    await screen.findByRole('button', { name: /Account menu/ });
    expect(server.callsTo('POST /auth/login')).toHaveLength(1);
  });
});

describe('registration', () => {
  it('validates every field, including whitespace-only values and the password match', async () => {
    const server = mockApi({ 'GET /auth/me': signedOut });
    renderApp('/register');
    const user = await fillRegister({
      name: '   ',
      email: 'varun@',
      password: '        ',
      confirm: 'different',
    });

    expect(await screen.findByText('Please enter your full name.')).toBeInTheDocument();
    expect(screen.getByText('Please enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Password cannot be only spaces.')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Password'));
    await user.type(screen.getByLabelText('Password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Password must be at least 8 characters.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Password'));
    await user.type(screen.getByLabelText('Password'), '€'.repeat(25)); // 75 bytes
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(
      await screen.findByText('Password is too long. Use at most 72 bytes.'),
    ).toBeInTheDocument();
    expect(server.callsTo('POST /auth/register')).toHaveLength(0);
  });

  it('toggles each password field independently', async () => {
    mockApi({ 'GET /auth/me': signedOut });
    renderApp('/register');
    const user = userEvent.setup();
    const password = await screen.findByLabelText('Password');
    const confirm = screen.getByLabelText('Confirm password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    expect(confirm).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: 'Hide password' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show confirm password' }));
    expect(confirm).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('creates the account, sends only name, email and password, and opens the dashboard', async () => {
    const server = mockApi({
      'GET /auth/me': signedOut,
      'POST /auth/register': () => ({
        status: 201,
        body: { success: true, data: { user: testUser } },
      }),
    });
    renderApp('/register');
    await fillRegister({
      name: '  Varun Manchikanti ',
      email: 'Varun@Example.com',
      password: 'Example@123',
      confirm: 'Example@123',
    });

    expect(await screen.findByRole('heading', { level: 1, name: /, Varun$/ })).toBeInTheDocument();
    expect(location()).toBe('/dashboard');
    expect(server.callsTo('POST /auth/register')[0]!.body).toEqual({
      name: 'Varun Manchikanti',
      email: 'varun@example.com',
      password: 'Example@123',
    });
    expect(server.callsTo('POST /auth/login')).toHaveLength(0);
  });

  it('shows a duplicate email next to the email field', async () => {
    mockApi({
      'GET /auth/me': signedOut,
      'POST /auth/register': () =>
        fail(409, 'CONFLICT', 'An account with this email already exists'),
    });
    renderApp('/register');
    await fillRegister({
      name: 'Varun',
      email: 'varun@example.com',
      password: 'Example@123',
      confirm: 'Example@123',
    });

    const email = screen.getByLabelText('Email address');
    await waitFor(() =>
      expect(email).toHaveAccessibleDescription('An account with this email already exists.'),
    );
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument(); // shown once, not duplicated
  });

  it('puts backend validation messages on the matching fields', async () => {
    mockApi({
      'GET /auth/me': signedOut,
      'POST /auth/register': () =>
        fail(400, 'VALIDATION_ERROR', 'Request validation failed', {
          issues: [{ path: 'name', message: 'Name must be at most 100 characters' }],
        }),
    });
    renderApp('/register');
    await fillRegister({
      name: 'Varun',
      email: 'varun@example.com',
      password: 'Example@123',
      confirm: 'Example@123',
    });
    expect(await screen.findByText('Name must be at most 100 characters.')).toBeInTheDocument();
  });
});

describe('session', () => {
  it('restores a signed-in session without showing the login page, and keeps guests out of /login', async () => {
    const server = mockApi({ 'GET /auth/me': () => userReply() });
    renderApp('/login');

    expect(await screen.findByRole('heading', { level: 1, name: /, Varun$/ })).toBeInTheDocument();
    expect(location()).toBe('/dashboard');
    expect(screen.queryByRole('heading', { name: 'Welcome back' })).not.toBeInTheDocument();
    expect(server.callsTo('GET /auth/me')).toHaveLength(1);
  });

  it('offers a retry when the server cannot be reached, instead of signing the user out', async () => {
    const server = mockApi({ 'GET /auth/me': () => 'network' });
    renderApp('/dashboard');

    expect(await screen.findByText("We can't reach Sweety right now")).toBeInTheDocument();
    expect(location()).toBe('/dashboard');

    server.routes['GET /auth/me'] = () => userReply();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 1, name: /, Varun$/ })).toBeInTheDocument();
  });

  it('logs out, clears private cached data and returns to the login page', async () => {
    const server = mockApi({
      'GET /auth/me': () => userReply(),
      'POST /auth/logout': () => ok({ success: true }),
    });
    const { queryClient } = renderApp('/dashboard');
    queryClient.setQueryData(['readings', 'history'], [{ value: 140 }]);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Account menu/ }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByText('Varun Manchikanti')).toBeInTheDocument();
    expect(within(menu).getByText('varun@example.com')).toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitem', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(location()).toBe('/login');
    expect(queryClient.getQueryData(['readings', 'history'])).toBeUndefined();
    expect(queryClient.getQueryData(['auth', 'me'])).toBeNull();
    expect(server.callsTo('POST /auth/logout')).toHaveLength(1);
  });

  it('does not claim to have logged out when the request fails, and allows a retry', async () => {
    const server = mockApi({
      'GET /auth/me': () => userReply(),
      'POST /auth/logout': () => 'network',
    });
    renderApp('/dashboard');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Account menu/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Log out' }));
    expect(await screen.findByText('Could not sign out')).toBeInTheDocument();
    expect(location()).toBe('/dashboard');

    server.routes['POST /auth/logout'] = () => ok({ success: true });
    await user.click(await screen.findByRole('menuitem', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('handles an expired session once, even when several requests fail together', async () => {
    mockApi({
      'GET /auth/me': () => userReply(),
      'GET /reports/trends': () => fail(401, 'UNAUTHORIZED', 'Authentication required'),
    });
    const { queryClient } = renderApp('/reports');
    await screen.findByRole('heading', { level: 1, name: 'Reports' });
    queryClient.setQueryData(['reports', 'daily'], { count: 3 });

    await Promise.allSettled([
      api.get('/reports/trends'),
      api.get('/reports/trends'),
      api.get('/reports/trends'),
    ]);

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getAllByText('Your session has expired. Please sign in again.')).toHaveLength(1);
    expect(queryClient.getQueryData(['reports', 'daily'])).toBeUndefined();
  });

  it('does not show a session-expired message for a normal signed-out visit', async () => {
    mockApi({ 'GET /auth/me': signedOut });
    renderApp('/dashboard');
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.queryByText(/session has expired/)).not.toBeInTheDocument();
  });
});

describe('another tab', () => {
  it('notices a different account on focus and drops the previous account’s cached data', async () => {
    const server = mockApi({ 'GET /auth/me': () => userReply() });
    const { queryClient } = renderApp('/history');
    await screen.findByRole('button', { name: /Account menu for Varun Manchikanti/ });
    queryClient.setQueryData(['readings', testUser.id, { page: 1 }], {
      readings: [{ value: 140 }],
    });

    // Another tab logged out and signed in as Asha; this tab's cookie now belongs to her.
    server.routes['GET /auth/me'] = () =>
      userReply({ ...testUser, id: 'asha-id', name: 'Asha Rao', email: 'asha@example.com' });
    focusManager.setFocused(false);
    focusManager.setFocused(true);

    expect(
      await screen.findByRole('button', { name: /Account menu for Asha Rao/ }),
    ).toBeInTheDocument();
    expect(queryClient.getQueryData(['readings', testUser.id, { page: 1 }])).toBeUndefined();
    focusManager.setFocused(undefined);
  });

  it('returns to sign-in on focus when another tab logged out', async () => {
    const server = mockApi({ 'GET /auth/me': () => userReply() });
    const { queryClient } = renderApp('/history');
    await screen.findByRole('button', { name: /Account menu/ });
    queryClient.setQueryData(['reports', testUser.id, 'daily', '2026-10-15'], { count: 3 });

    server.routes['GET /auth/me'] = signedOut;
    focusManager.setFocused(false);
    focusManager.setFocused(true);

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(
      queryClient.getQueryData(['reports', testUser.id, 'daily', '2026-10-15']),
    ).toBeUndefined();
    focusManager.setFocused(undefined);
  });
});

describe('helpers', () => {
  it('only redirects to internal pages after login', () => {
    expect(safeRedirectPath('/history?date=2026-10-15')).toBe('/history?date=2026-10-15');
    for (const unsafe of [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      'javascript:alert(1)',
      undefined,
      42,
      '/login',
      '/register',
    ]) {
      expect(safeRedirectPath(unsafe)).toBe('/dashboard');
    }
  });

  it('builds initials and first names from real-world names', () => {
    expect(initialsOf('Varun Manchikanti')).toBe('VM');
    expect(initialsOf('Varun')).toBe('V');
    expect(initialsOf('  varun   kumar   manchikanti  ')).toBe('VM');
    expect(initialsOf('Élodie Ødegård')).toBe('ÉØ');
    expect(initialsOf('𝒜lice Smith')).toBe('𝒜S');
    expect(initialsOf('   ')).toBe('?');
    expect(firstNameOf('  Varun   Manchikanti ')).toBe('Varun');
  });
});
