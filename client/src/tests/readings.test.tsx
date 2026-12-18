import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { shiftISODate, todayISO } from '@/lib/dates';
import { dailyReply, fail, mockApi, ok, renderApp, userReply, type Reply } from './utils';

const today = todayISO();
const yesterday = shiftISODate(today, -1);
const tomorrow = shiftISODate(today, 1);

const morning = { id: 'r1', timeSlot: 'FASTING', value: 98 };
const breakfast = { id: 'r2', timeSlot: 'AFTER_BREAKFAST', value: 124 };
const lunch = { id: 'r3', timeSlot: 'AFTER_LUNCH', value: 158 };
const dinner = { id: 'r4', timeSlot: 'AFTER_DINNER', value: 132 };

const savedReply = (body: unknown, status = 201): Reply => ({
  status,
  body: {
    success: true,
    data: { reading: { id: 'new', ...(body as object), createdAt: '', updatedAt: '' } },
  },
});

/** Signed in, with a daily report per date. */
function dashboard(
  readingsByDate: Record<string, (typeof morning)[]>,
  extra: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    'GET /auth/me': () => userReply(),
    'GET /reports/daily': (_body, params) =>
      dailyReply(String(params.date), readingsByDate[String(params.date)] ?? []),
    ...extra,
  });
}

const dialog = (name: string) => screen.findByRole('dialog', { name });
const slotRadio = (scope: HTMLElement, label: string) =>
  within(scope).getByRole('radio', { name: new RegExp(`^${label.replace(/[()]/g, '\\$&')}`) });

describe('dashboard', () => {
  it("shows the signed-in user's real metrics and slots for the selected day", async () => {
    const server = dashboard({ [today]: [morning, breakfast, lunch] });
    renderApp('/dashboard');

    const summary = await screen.findByRole('region', { name: 'Summary' });
    expect(summary).toHaveTextContent('Average126.7mg/dl');
    expect(summary).toHaveTextContent('Highest158mg/dl');
    expect(summary).toHaveTextContent('Lowest98mg/dl');
    expect(screen.getByRole('img', { name: '3 of 4 readings recorded' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add After dinner reading' })).toBeInTheDocument();
    expect(server.callsTo('GET /reports/daily').map((call) => call.params)).toEqual([
      { date: today },
    ]);
  });

  it('marks a fully recorded day and still allows editing', async () => {
    dashboard({ [today]: [morning, breakfast, lunch, dinner] });
    renderApp('/dashboard');
    expect(await screen.findByText('All 4 readings recorded for this day.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '4 of 4 readings recorded' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add .* reading$/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Actions for / })).toHaveLength(4);
  });

  it('loads another day from the date navigation without showing the previous day’s values', async () => {
    const server = dashboard({ [today]: [morning, breakfast, lunch], [yesterday]: [dinner] });
    renderApp('/dashboard');
    await screen.findByRole('img', { name: '3 of 4 readings recorded' });

    await userEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    expect(
      await screen.findByRole('img', { name: '1 of 4 readings recorded' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(`/dashboard?date=${yesterday}`);
    expect(screen.queryByText('158')).not.toBeInTheDocument();
    expect(server.callsTo('GET /reports/daily').map((call) => call.params.date)).toEqual([
      today,
      yesterday,
    ]);

    await userEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(
      await screen.findByRole('img', { name: '3 of 4 readings recorded' }),
    ).toBeInTheDocument();
  });
});

describe('adding a reading', () => {
  it.each([40, 600])(
    'quick entry preselects the slot and date, disables taken slots and sends %i as a number',
    async (value) => {
      const server = dashboard(
        { [today]: [morning, breakfast, lunch] },
        { 'POST /readings': (body) => savedReply(body) },
      );
      renderApp('/dashboard');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Add After dinner reading' }));
      const form = await dialog('Add reading');
      expect(within(form).getByLabelText('Date')).toHaveValue(today);
      expect(slotRadio(form, 'After dinner')).toBeChecked();
      expect(slotRadio(form, 'Morning (fasting)')).toBeDisabled();
      expect(within(form).getByText('Recorded · 98 mg/dl')).toBeInTheDocument();

      await user.type(within(form).getByLabelText('Glucose value'), String(value));
      await user.click(within(form).getByRole('button', { name: 'Save reading' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(server.callsTo('POST /readings')[0]!.body).toEqual({
        date: today,
        timeSlot: 'AFTER_DINNER',
        value,
      });
      expect(typeof (server.callsTo('POST /readings')[0]!.body as { value: unknown }).value).toBe(
        'number',
      );
      expect(await screen.findByText('Reading added.')).toBeInTheDocument();
      // The dashboard re-reads the day after saving.
      await waitFor(() => expect(server.callsTo('GET /reports/daily').length).toBeGreaterThan(1));
    },
  );

  it('rejects a missing value, out-of-range values, decimals and future dates before sending', async () => {
    const server = dashboard({ [today]: [] });
    renderApp('/dashboard');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Add reading' }));
    const form = await dialog('Add reading');
    expect(slotRadio(form, 'Morning (fasting)')).toBeChecked(); // first free slot
    const value = within(form).getByLabelText('Glucose value');
    const save = within(form).getByRole('button', { name: 'Save reading' });

    await user.click(save);
    expect(await within(form).findByText('Please enter a glucose value.')).toBeInTheDocument();

    for (const bad of ['39', '601', '12.5', '120.0', 'abc', '1e2', '-50']) {
      await user.clear(value);
      await user.type(value, bad);
      await user.click(save);
      expect(
        await within(form).findByText('Value must be a whole number between 40 and 600 mg/dl.'),
      ).toBeInTheDocument();
    }

    await user.clear(value);
    await user.type(value, '120');
    fireEvent.change(within(form).getByLabelText('Date'), { target: { value: tomorrow } });
    await user.click(save);
    expect(await within(form).findByText('Date cannot be in the future.')).toBeInTheDocument();
    expect(server.callsTo('POST /readings')).toHaveLength(0);
  });

  it('shows a duplicate-slot error from the server, keeps the values and allows a retry', async () => {
    let attempt = 0;
    const server = dashboard(
      { [today]: [] },
      {
        'POST /readings': (body) =>
          ++attempt === 1
            ? fail(
                409,
                'READING_SLOT_EXISTS',
                'You already have a Morning (fasting) reading for this date.',
              )
            : savedReply(body),
      },
    );
    renderApp('/dashboard');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Add Morning (fasting) reading' }));
    const form = await dialog('Add reading');
    await user.type(within(form).getByLabelText('Glucose value'), '110');
    await user.click(within(form).getByRole('button', { name: 'Save reading' }));

    expect(await within(form).findByRole('alert')).toHaveTextContent(
      'You already have a Morning (fasting) reading for this date.',
    );
    expect(within(form).getByLabelText('Glucose value')).toHaveValue('110');
    await user.click(within(form).getByRole('button', { name: 'Save reading' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(server.callsTo('POST /readings')).toHaveLength(2);
  });

  it('checks slot availability for the date chosen in the form, not the dashboard date', async () => {
    const server = dashboard({
      [today]: [morning, breakfast, lunch, dinner],
      [yesterday]: [lunch],
    });
    renderApp('/dashboard');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Add reading' }));
    const form = await dialog('Add reading');
    expect(await within(form).findByRole('alert')).toHaveTextContent(
      'You can add only 4 readings per day.',
    );
    expect(within(form).getByRole('button', { name: 'Save reading' })).toBeDisabled();

    fireEvent.change(within(form).getByLabelText('Date'), { target: { value: yesterday } });
    await waitFor(() => expect(slotRadio(form, 'After lunch')).toBeDisabled());
    expect(slotRadio(form, 'Morning (fasting)')).toBeEnabled();
    expect(within(form).queryByRole('alert')).not.toBeInTheDocument();
    expect(server.callsTo('GET /reports/daily').map((call) => call.params.date)).toContain(
      yesterday,
    );
  });
});

describe('dialog focus', () => {
  it('returns focus to the button that opened the reading dialog when it is closed', async () => {
    dashboard({ [today]: [morning] });
    renderApp('/dashboard');
    const user = userEvent.setup();
    const opener = await screen.findByRole('button', { name: 'Add After lunch reading' });

    await user.click(opener);
    await dialog('Add reading');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  });
});

describe('editing and deleting', () => {
  it('edits a reading on a full day without the reading conflicting with itself', async () => {
    const server = dashboard(
      { [today]: [morning, breakfast, lunch, dinner] },
      { 'PUT /readings/r3': (body) => savedReply(body, 200) },
    );
    renderApp('/dashboard');
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('button', { name: 'Actions for After lunch reading' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const form = await dialog('Edit reading');

    expect(slotRadio(form, 'After lunch')).toBeChecked();
    expect(slotRadio(form, 'After lunch')).toBeEnabled();
    expect(within(form).getByText('This reading')).toBeInTheDocument();
    expect(slotRadio(form, 'After dinner')).toBeDisabled();
    expect(within(form).getByLabelText('Glucose value')).toHaveValue('158');
    expect(
      within(form).queryByText('You can add only 4 readings per day.'),
    ).not.toBeInTheDocument();

    await user.clear(within(form).getByLabelText('Glucose value'));
    await user.type(within(form).getByLabelText('Glucose value'), '150');
    await user.click(within(form).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(server.callsTo('PUT /readings/r3')[0]!.body).toEqual({
      date: today,
      timeSlot: 'AFTER_LUNCH',
      value: 150,
    });
    expect(await screen.findByText('Reading updated.')).toBeInTheDocument();
  });

  it('asks for confirmation, names the exact reading and deletes it once', async () => {
    const server = dashboard(
      { [today]: [morning] },
      { 'DELETE /readings/r1': () => ok({ success: true }) },
    );
    renderApp('/dashboard');
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('button', { name: 'Actions for Morning (fasting) reading' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete reading?' });

    expect(confirm).toHaveTextContent(
      /delete the Morning \(fasting\) reading of 98 mg\/dl recorded on .+\? This action cannot be undone\./,
    );
    expect(within(confirm).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.click(within(confirm).getByRole('button', { name: 'Delete reading' }));

    expect(await screen.findByText('Reading deleted.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(server.callsTo('DELETE /readings/r1')).toHaveLength(1);
  });
});

describe('reading history', () => {
  const TOTAL = 45;
  const historyPage = (params: Record<string, string | number>, total = TOTAL): Reply => {
    const page = Number(params.page);
    const count = Math.max(0, Math.min(20, total - (page - 1) * 20));
    const readings = Array.from({ length: count }, (_, i) => ({
      id: `h${page}-${i}`,
      date: shiftISODate(today, -((page - 1) * 20 + i)),
      timeSlot: 'FASTING',
      value: 100 + i,
      createdAt: '',
      updatedAt: '',
    }));
    const totalPages = Math.ceil(total / 20);
    return ok({
      success: true,
      data: {
        readings,
        pagination: {
          page,
          limit: 20,
          total,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },
      },
    });
  };
  const history = (handler: (params: Record<string, string | number>) => Reply) =>
    mockApi({
      'GET /auth/me': () => userReply(),
      'GET /readings': (_body, params) => handler(params),
    });

  it('pages through the server’s results, 20 at a time', async () => {
    const server = history((params) => historyPage(params));
    renderApp('/history');
    const user = userEvent.setup();

    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(21); // header + 20
    expect(screen.getByText('Showing 1–20 of 45 readings')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Showing 21–40 of 45 readings')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Showing 41–45 of 45 readings')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(server.callsTo('GET /readings').map((call) => call.params.page)).toEqual([1, 2, 3]);
  });

  it('filters by slot and date range, rejects a reversed range and clears filters', async () => {
    const server = history((params) => historyPage(params, 3));
    renderApp('/history?page=2');
    const user = userEvent.setup();
    await screen.findByRole('table');

    await user.selectOptions(screen.getByLabelText('Time slot'), 'FASTING');
    await waitFor(() =>
      expect(server.calls.at(-1)!.params).toEqual({ page: 1, limit: 20, timeSlot: 'FASTING' }),
    );

    fireEvent.change(screen.getByLabelText('From'), { target: { value: today } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: yesterday } });
    expect(
      await screen.findByText('The start date must be on or before the end date.'),
    ).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(
      server.calls.some(
        (call) => call.params.startDate === today && call.params.endDate === yesterday,
      ),
    ).toBe(false);

    fireEvent.change(screen.getByLabelText('From'), { target: { value: yesterday } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: today } });
    await waitFor(() =>
      expect(server.calls.at(-1)!.params).toEqual({
        page: 1,
        limit: 20,
        timeSlot: 'FASTING',
        startDate: yesterday,
        endDate: today,
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(server.calls.at(-1)!.params).toEqual({ page: 1, limit: 20 }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/history$/);
  });

  it('shows the right empty state with and without filters', async () => {
    history((params) => historyPage(params, 0));
    renderApp('/history');
    expect(await screen.findByText('No readings yet.')).toBeInTheDocument();
    expect(screen.getByText('Add your first glucose reading to get started.')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Time slot'), 'AFTER_DINNER');
    expect(await screen.findByText('No readings match your filters.')).toBeInTheDocument();
    const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' });
    await userEvent.click(clearButtons.at(-1)!);
    expect(await screen.findByText('No readings yet.')).toBeInTheDocument();
  });

  it('offers a retry when readings cannot be loaded', async () => {
    let failing = true;
    history((params) => (failing ? 'network' : historyPage(params, 1)));
    renderApp('/history');
    expect(await screen.findByText("We couldn't load your readings.")).toBeInTheDocument();
    failing = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Showing 1–1 of 1 reading')).toBeInTheDocument();
  });

  it('returns to the last valid page when the current page no longer exists', async () => {
    const server = history((params) => historyPage(params, 25));
    renderApp('/history?page=5');
    expect(await screen.findByText('Showing 21–25 of 25 readings')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/history?page=2');
    expect(server.callsTo('GET /readings').map((call) => call.params.page)).toEqual([5, 2]);
  });
});
