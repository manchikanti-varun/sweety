import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DailyReadings } from '@/features/dashboard/DailyReadings';
import { GlucoseTrend } from '@/features/dashboard/GlucoseTrend';
import { SummaryStats } from '@/features/dashboard/SummaryStats';
import type { DailyReportReading } from '@/types/api';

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
  it('shows an empty state instead of a flat zero line when no day has readings', () => {
    const points = ['2026-12-16', '2026-12-17'].map((date) => ({
      date,
      average: null,
      highest: null,
      lowest: null,
      count: 0,
    }));
    render(
      <GlucoseTrend
        trends={{ period: '7d', startDate: '2026-12-16', endDate: '2026-12-17', points }}
        period="7d"
        onPeriodChange={vi.fn()}
      />,
    );
    expect(screen.getByText('No readings in this period')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Last 7 days/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
