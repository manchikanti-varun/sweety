import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  csvField,
  csvFileName,
  fetchReadingsInRange,
  readingsToCsv,
} from '@/features/reports/exportCsv';
import { shiftISODate, todayISO } from '@/lib/dates';
import type { Reading } from '@/types/api';
import { dailyReply, mockApi, ok, renderApp, userReply, type Reply } from './utils';

const summary = (
  highest: number | null,
  lowest: number | null,
  average: number | null,
  count: number,
) => ({
  highest,
  lowest,
  average,
  count,
});

const rangeReply = (
  type: string,
  selectedDate: string,
  startDate: string,
  endDate: string,
  s = summary(null, null, null, 0),
): Reply =>
  ok({
    success: true,
    data: {
      reportType: type === 'mtd' ? 'MONTH_TO_DATE' : 'MONTHLY',
      selectedDate,
      startDate,
      endDate,
      summary: s,
    },
  });

/** Trend points from startDate to the requested date, with values only on the given days. */
function trendsReply(
  start: string,
  end: string,
  period: string,
  values: Record<string, number> = {},
): Reply {
  const points = [];
  for (
    let d = new Date(`${start}T00:00:00Z`);
    d <= new Date(`${end}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    const date = d.toISOString().slice(0, 10);
    const value = values[date];
    points.push(
      value === undefined
        ? { date, average: null, highest: null, lowest: null, count: 0 }
        : { date, average: value, highest: value, lowest: value, count: 1 },
    );
  }
  return ok({ success: true, data: { period, startDate: start, endDate: end, points } });
}

const location = () => screen.getByTestId('location').textContent;

describe('reports page', () => {
  it('shows the daily report with metrics, slots in order and a link to the overview', async () => {
    const server = mockApi({
      'GET /auth/me': () => userReply(),
      'GET /reports/daily': (_b, params) =>
        dailyReply(String(params.date), [
          { id: 'c', timeSlot: 'AFTER_LUNCH', value: 158 },
          { id: 'a', timeSlot: 'FASTING', value: 98 },
          { id: 'b', timeSlot: 'AFTER_BREAKFAST', value: 124 },
        ]),
    });
    renderApp('/reports?date=2026-10-15');

    expect(
      await screen.findByRole('heading', { level: 2, name: '15 October 2026' }),
    ).toBeInTheDocument();
    const summaryRegion = screen.getByRole('region', { name: 'Summary' });
    expect(summaryRegion).toHaveTextContent('Average126.7mg/dl');
    expect(summaryRegion).toHaveTextContent('Readings3');
    expect(summaryRegion).not.toHaveTextContent('of 4');

    const list = screen.getByRole('region', { name: 'Readings' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Morning (fasting)98 mg/dl', 'After breakfast124 mg/dl', 'After lunch158 mg/dl']);
    expect(screen.getByRole('link', { name: 'View in overview' })).toHaveAttribute(
      'href',
      '/dashboard?date=2026-10-15',
    );
    // Hidden tabs are not requested.
    expect(server.calls.map((call) => call.route)).toEqual(['GET /auth/me', 'GET /reports/daily']);
  });

  it('switches to month to date, keeps the date in the URL and charts the same range', async () => {
    const server = mockApi({
      'GET /auth/me': () => userReply(),
      'GET /reports/daily': (_b, params) => dailyReply(String(params.date), []),
      'GET /reports/mtd': (_b, params) =>
        rangeReply(
          'mtd',
          String(params.date),
          '2026-10-01',
          '2026-10-15',
          summary(185, 86, 131.4, 48),
        ),
      'GET /reports/trends': (_b, params) =>
        trendsReply('2026-10-01', String(params.date), String(params.period), {
          '2026-10-03': 120,
        }),
    });
    renderApp('/reports?date=2026-10-15');
    await screen.findByRole('heading', { level: 2, name: '15 October 2026' });

    await userEvent.click(screen.getByRole('tab', { name: 'Month to date' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: '1–15 October 2026' }),
    ).toBeInTheDocument();
    expect(location()).toBe('/reports?type=mtd&date=2026-10-15');
    expect(screen.getByRole('region', { name: 'Summary' })).toHaveTextContent(
      'Average131.4mg/dlHighest185mg/dlLowest86mg/dlReadings48',
    );

    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(15); // 1st to 15th, nothing after the selected date
    expect(rows[2]).toHaveTextContent('3 October 2026120.0 mg/dl');
    expect(rows[3]).toHaveTextContent('No readings');
    expect(server.callsTo('GET /reports/trends')[0]!.params).toEqual({
      date: '2026-10-15',
      period: 'mtd',
    });
  });

  it.each([
    ['2026-01-20', '2025-12-01', '2025-12-31', '1–31 December 2025', 31],
    ['2024-03-10', '2024-02-01', '2024-02-29', '1–29 February 2024', 29],
    ['2025-03-10', '2025-02-01', '2025-02-28', '1–28 February 2025', 28],
  ])(
    'previous month for %s charts the whole month by asking for mtd ending on its last day',
    async (selected, start, end, rangeLabel, days) => {
      const server = mockApi({
        'GET /auth/me': () => userReply(),
        'GET /reports/monthly': (_b, params) =>
          rangeReply('monthly', String(params.date), start, end, summary(140, 100, 120, 2)),
        'GET /reports/trends': (_b, params) =>
          trendsReply(start, String(params.date), String(params.period), {
            [start]: 100,
            [end]: 140,
          }),
      });
      renderApp(`/reports?type=monthly&date=${selected}`);

      expect(
        await screen.findByRole('heading', { level: 2, name: rangeLabel }),
      ).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Summary' })).toHaveTextContent(
        'Average120.0mg/dl',
      );
      const table = await screen.findByRole('table');
      expect(within(table).getAllByRole('row')).toHaveLength(days + 1);
      expect(server.callsTo('GET /reports/monthly')[0]!.params).toEqual({ date: selected });
      expect(server.callsTo('GET /reports/trends')[0]!.params).toEqual({
        date: end,
        period: 'mtd',
      });
    },
  );

  it('shows friendly empty states and does not request a chart for an empty period', async () => {
    const server = mockApi({
      'GET /auth/me': () => userReply(),
      'GET /reports/daily': (_b, params) => dailyReply(String(params.date), []),
      'GET /reports/monthly': (_b, params) =>
        rangeReply('monthly', String(params.date), '2026-09-01', '2026-09-30'),
    });
    renderApp('/reports?date=2026-10-15');
    expect(await screen.findByText('No readings recorded for this date.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Summary' })).toHaveTextContent(
      'Average—Highest—Lowest—Readings0',
    );
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();

    await userEvent.click(screen.getByRole('tab', { name: 'Previous month' }));
    expect(await screen.findByText('No readings recorded last month.')).toBeInTheDocument();
    expect(server.callsTo('GET /reports/trends')).toHaveLength(0);
  });

  it('keeps the summary when only the chart fails, and retries the chart on its own', async () => {
    let chartFails = true;
    mockApi({
      'GET /auth/me': () => userReply(),
      'GET /reports/mtd': (_b, params) =>
        rangeReply(
          'mtd',
          String(params.date),
          '2026-10-01',
          '2026-10-15',
          summary(150, 90, 120, 2),
        ),
      'GET /reports/trends': (_b, params) =>
        chartFails
          ? 'network'
          : trendsReply('2026-10-01', String(params.date), 'mtd', { '2026-10-02': 120 }),
    });
    renderApp('/reports?type=mtd&date=2026-10-15');

    expect(await screen.findByText("We couldn't load your glucose trend.")).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Summary' })).toHaveTextContent('Readings2');
    chartFails = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('shows one error with a retry when the report itself fails, and ignores bad URL values', async () => {
    let fails = true;
    mockApi({
      'GET /auth/me': () => userReply(),
      'GET /reports/daily': (_b, params) =>
        fails ? 'network' : dailyReply(String(params.date), []),
    });
    renderApp('/reports?type=yearly&date=2999-01-01');
    expect(await screen.findByText("We couldn't load your report.")).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Daily' })).toHaveAttribute('aria-selected', 'true');
    fails = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No readings recorded for this date.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next day' })).toBeDisabled(); // fell back to today
  });

  it('picks a date with the keyboard through the calendar button', async () => {
    mockApi({
      'GET /auth/me': () => userReply(),
      'GET /reports/daily': (_b, params) => dailyReply(String(params.date), []),
    });
    renderApp('/reports?date=2026-10-15');
    await screen.findByRole('heading', { level: 2, name: '15 October 2026' });
    const user = userEvent.setup();

    const calendar = screen.getByRole('button', { name: 'Choose a date' });
    calendar.focus();
    await user.keyboard('{Enter}');
    const input = screen.getByLabelText('Date');
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: '2026-09-30' } });
    await user.keyboard('{Enter}');

    expect(
      await screen.findByRole('heading', { level: 2, name: '30 September 2026' }),
    ).toBeInTheDocument();
    expect(location()).toBe('/reports?date=2026-09-30');
    expect(calendar).toHaveFocus();

    await user.keyboard(' '); // Space opens it too
    expect(screen.getByLabelText('Date')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByLabelText('Date')).not.toBeInTheDocument();
  });
});

describe('dashboard trend chart', () => {
  it('ends on the selected date, follows date and period changes, and refreshes after a save', async () => {
    const today = todayISO();
    const server = mockApi({
      'GET /auth/me': () => userReply(),
      'GET /reports/daily': (_b, params) => dailyReply(String(params.date), []),
      'GET /reports/trends': (_b, params) =>
        trendsReply(String(params.date), String(params.date), String(params.period)),
      'POST /readings': (body) => ({
        status: 201,
        body: { success: true, data: { reading: { id: 'n', ...(body as object) } } },
      }),
    });
    renderApp('/dashboard');
    await screen.findByText('No readings for this period.');
    expect(server.callsTo('GET /reports/trends').map((call) => call.params)).toEqual([
      { date: today, period: '7d' },
    ]);

    await userEvent.click(screen.getByRole('button', { name: /Last 30 days/ }));
    await waitFor(() =>
      expect(server.callsTo('GET /reports/trends').at(-1)!.params).toEqual({
        date: today,
        period: '30d',
      }),
    );

    // Moving the dashboard date moves the chart's end date.
    await userEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() =>
      expect(server.callsTo('GET /reports/trends').at(-1)!.params).toEqual({
        date: shiftISODate(today, -1),
        period: '30d',
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Today' }));
    await screen.findByRole('button', { name: 'Add Morning (fasting) reading' });

    const before = server.callsTo('GET /reports/trends').length;
    await userEvent.click(screen.getByRole('button', { name: 'Add Morning (fasting) reading' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add reading' });
    await userEvent.type(within(dialog).getByLabelText('Glucose value'), '110');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save reading' }));
    await waitFor(() =>
      expect(server.callsTo('GET /reports/trends').length).toBeGreaterThan(before),
    );
  });
});

describe('CSV export', () => {
  const reading = (
    n: number,
    date: string,
    timeSlot: Reading['timeSlot'] = 'FASTING',
  ): Reading => ({
    id: `id-${n}`,
    date,
    timeSlot,
    value: 100 + (n % 50),
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });

  it('fetches every page so a month with more than 100 readings exports completely', async () => {
    // 124 readings: 31 days x 4 slots, served newest first like the API.
    const slots = ['FASTING', 'AFTER_BREAKFAST', 'AFTER_LUNCH', 'AFTER_DINNER'] as const;
    const all = Array.from({ length: 31 }, (_, d) =>
      slots.map((slot, s) =>
        reading(d * 4 + s, `2026-08-${String(31 - d).padStart(2, '0')}`, slot),
      ),
    ).flat();
    const server = mockApi({
      'GET /readings': (_b, params) => {
        const page = Number(params.page);
        const limit = Number(params.limit);
        return ok({
          success: true,
          data: {
            readings: all.slice((page - 1) * limit, page * limit),
            pagination: {
              page,
              limit,
              total: all.length,
              totalPages: Math.ceil(all.length / limit),
              hasNextPage: page * limit < all.length,
              hasPreviousPage: page > 1,
            },
          },
        });
      },
    });

    const readings = await fetchReadingsInRange('2026-08-01', '2026-08-31');
    expect(readings).toHaveLength(124);
    expect(server.callsTo('GET /readings').map((call) => call.params)).toEqual([
      { page: 1, limit: 100, startDate: '2026-08-01', endDate: '2026-08-31' },
      { page: 2, limit: 100, startDate: '2026-08-01', endDate: '2026-08-31' },
    ]);

    const lines = readingsToCsv(readings).trimEnd().split('\r\n');
    expect(lines).toHaveLength(125);
    expect(lines[0]).toBe('Date,Time Slot,Glucose (mg/dl)');
    expect(lines.slice(1, 5).map((line) => line.split(',').slice(0, 2).join(','))).toEqual([
      '2026-08-01,Morning (fasting)',
      '2026-08-01,After breakfast',
      '2026-08-01,After lunch',
      '2026-08-01,After dinner',
    ]);
    expect(lines.join('\n')).not.toMatch(/id-|@|createdAt/);
    expect(csvFileName('2026-08-01', '2026-08-31')).toBe(
      'sweety-readings-2026-08-01-to-2026-08-31.csv',
    );
  });

  it('refuses to export a partial list when readings change between pages', async () => {
    let total = 150;
    mockApi({
      'GET /readings': (_b, params) => {
        const page = Number(params.page);
        const result = ok({
          success: true,
          data: {
            readings: Array.from({ length: page === 1 ? 100 : 50 }, (_, i) =>
              reading(page * 1000 + i, '2026-08-10'),
            ),
            pagination: {
              page,
              limit: 100,
              total,
              totalPages: 2,
              hasNextPage: page === 1,
              hasPreviousPage: page > 1,
            },
          },
        });
        total = 149; // a reading was deleted after page 1
        return result;
      },
    });
    await expect(fetchReadingsInRange('2026-08-01', '2026-08-31')).rejects.toThrow(
      'Your readings changed while exporting',
    );
  });

  it('escapes fields with commas, quotes or line breaks and sorts rows oldest first', () => {
    expect(csvField('After lunch')).toBe('After lunch');
    expect(csvField('Lunch, late')).toBe('"Lunch, late"');
    expect(csvField('The "big" one')).toBe('"The ""big"" one"');
    expect(csvField('two\nlines')).toBe('"two\nlines"');
    expect(csvField(145)).toBe('145');

    const lines = readingsToCsv([
      reading(1, '2026-08-02', 'AFTER_LUNCH'),
      reading(2, '2026-08-01'),
    ]).split('\r\n');
    expect(lines.slice(1, 3)).toEqual([
      '2026-08-01,Morning (fasting),102',
      '2026-08-02,After lunch,101',
    ]);
  });
});
