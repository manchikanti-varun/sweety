import type { UseQueryResult } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DailyReadings } from '@/features/dashboard/DailyReadings';
import { GlucoseTrend } from '@/features/dashboard/GlucoseTrend';
import { SummaryStats } from '@/features/dashboard/SummaryStats';
import type { DailyReportReading, TrendsReport } from '@/types/api';

describe('SummaryStats', () => {
  it('shows the metrics with one decimal for the average and the recorded progress', () => {
    render(
      <SummaryStats
        summary={{ average: 126.7, highest: 158, lowest: 98, count: 3 }}
        maxReadings={4}
      />,
    );
    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(summary).toHaveTextContent('Average126.7mg/dl');
    expect(summary).toHaveTextContent('Highest158mg/dl');
    expect(summary).toHaveTextContent('Lowest98mg/dl');
    expect(summary).toHaveTextContent('Recorded3of 4');
    expect(screen.getByRole('img', { name: '3 of 4 readings recorded' })).toBeInTheDocument();
  });

  it('keeps the decimal on whole averages and shows an em dash, never 0, when there is no data', () => {
    const { rerender } = render(
      <SummaryStats summary={{ average: 144, highest: 200, lowest: 100, count: 5 }} />,
    );
    expect(screen.getByRole('region', { name: 'Summary' })).toHaveTextContent('144.0');

    rerender(
      <SummaryStats
        summary={{ average: null, highest: null, lowest: null, count: 0 }}
        maxReadings={4}
      />,
    );
    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(within(summary).getAllByText('—')).toHaveLength(3);
    expect(summary).not.toHaveTextContent('mg/dl');
    expect(screen.getByRole('img', { name: '0 of 4 readings recorded' })).toBeInTheDocument();
  });
});

describe('DailyReadings', () => {
  const readings: DailyReportReading[] = [
    { id: '1', date: '2026-12-17', timeSlot: 'FASTING', value: 98 },
    { id: '3', date: '2026-12-17', timeSlot: 'AFTER_LUNCH', value: 158 },
  ];

  it('lists all four slots with values for recorded ones and an add action for missing ones', async () => {
    const onAdd = vi.fn();
    const onEdit = vi.fn();
    render(
      <DailyReadings
        title="Today's readings"
        readings={readings}
        onAdd={onAdd}
        onEdit={onEdit}
        onDelete={vi.fn()}
      />,
    );

    const rows = screen.getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Morning (fasting)98mg/dl',
      'After breakfastAdd reading',
      'After lunch158mg/dl',
      'After dinnerAdd reading',
    ]);

    await userEvent.click(screen.getByRole('button', { name: 'Add After dinner reading' }));
    expect(onAdd).toHaveBeenCalledWith('AFTER_DINNER');

    await userEvent.click(screen.getByRole('button', { name: 'Actions for After lunch reading' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalledWith(readings[1]);
  });
});

describe('GlucoseTrend', () => {
  const point = (
    date: string,
    average: number | null,
    highest: number | null = average,
    lowest = highest,
    count = average === null ? 0 : 1,
  ) => ({
    date,
    average,
    highest,
    lowest,
    count,
  });
  const loaded = (points: ReturnType<typeof point>[]) =>
    ({
      data: { period: '7d', startDate: points[0]!.date, endDate: points.at(-1)!.date, points },
      isError: false,
    }) as unknown as UseQueryResult<TrendsReport>;

  it('shows a friendly empty state, not an empty grid, when no day has readings', async () => {
    render(
      <GlucoseTrend
        trends={loaded([point('2026-12-16', null), point('2026-12-17', null)])}
        period="7d"
        onPeriodChange={vi.fn()}
      />,
    );
    expect(await screen.findByText('No readings for this period.')).toBeInTheDocument();
    expect(screen.getByText('Add readings to see your glucose trend.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Last 7 days/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('keeps missing days as gaps and lists every day for screen readers', async () => {
    render(
      <GlucoseTrend
        trends={loaded([
          point('2026-10-13', 126.7, 158, 98, 3),
          point('2026-10-14', null),
          point('2026-10-15', 120, 120, 120, 1),
        ])}
      />,
    );
    const rows = within(await screen.findByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.textContent);
    expect(rows).toEqual([
      '13 October 2026126.7 mg/dl158 mg/dl98 mg/dl3',
      '14 October 2026No readings',
      '15 October 2026120.0 mg/dl120 mg/dl120 mg/dl1',
    ]);
    expect(screen.queryByRole('group', { name: 'Trend period' })).not.toBeInTheDocument();
  });
});
