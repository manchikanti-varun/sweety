import type { UseQueryResult } from '@tanstack/react-query';
import { ChartLine } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDateRange, formatFullDate, formatShortDate } from '@/lib/dates';
import { formatAverage, formatGlucose } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { TrendPeriod, TrendPoint, TrendsReport } from '@/types/api';

const PERIODS: { value: TrendPeriod; label: string; shortLabel: string }[] = [
  { value: '7d', label: 'Last 7 days', shortLabel: '7 days' },
  { value: '30d', label: 'Last 30 days', shortLabel: '30 days' },
  { value: 'mtd', label: 'Month to date', shortLabel: 'This month' },
];

const CHART_HEIGHT = 260;

interface GlucoseTrendProps {
  trends: UseQueryResult<TrendsReport>;
  title?: string;
  /** Shows the Last 7 days / Last 30 days / Month to date switch when given. */
  period?: TrendPeriod;
  onPeriodChange?: (period: TrendPeriod) => void;
}

function TrendTooltip({ active, payload }: TooltipContentProps) {
  const point = payload?.[0]?.payload as TrendPoint | undefined;
  if (!active || !point || point.average === null) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold">{formatFullDate(point.date)}</p>
      <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-3 tabular-nums">
        <dt className="text-muted-foreground">Average</dt>
        <dd>{formatAverage(point.average)} mg/dl</dd>
        <dt className="text-muted-foreground">Highest</dt>
        <dd>{point.highest} mg/dl</dd>
        <dt className="text-muted-foreground">Lowest</dt>
        <dd>{point.lowest} mg/dl</dd>
        <dt className="text-muted-foreground">Readings</dt>
        <dd>{point.count}</dd>
      </dl>
    </div>
  );
}

/** Daily average glucose. Days without readings stay null, so the line shows a real gap. */
export function GlucoseTrend({
  trends,
  title = 'Glucose trend',
  period,
  onPeriodChange,
}: GlucoseTrendProps) {
  const data = trends.data;

  return (
    <Card aria-labelledby="glucose-trend-title" className="flex min-w-0 flex-col p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="glucose-trend-title" className="text-[21px] font-semibold md:text-[22px]">
            {title}
          </h2>
          <p className="text-sm text-muted-foreground">Daily average · mg/dl</p>
        </div>
        {period && onPeriodChange && (
          <div
            role="group"
            aria-label="Trend period"
            className="grid w-full grid-cols-3 rounded-lg border border-border bg-muted p-0.5 sm:flex sm:w-auto"
          >
            {PERIODS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={period === option.value}
                onClick={() => onPeriodChange(option.value)}
                className={cn(
                  'min-h-10 rounded-md px-2.5 text-[13px] font-semibold whitespace-nowrap transition-colors sm:min-h-9 sm:px-3',
                  period === option.value
                    ? 'bg-card text-primary shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span className="sm:hidden">{option.shortLabel}</span>
                <span className="hidden sm:inline">{option.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {trends.isError ? (
        <ErrorState
          title="We couldn't load your glucose trend."
          message={trends.error.message}
          onRetry={() => void trends.refetch()}
        />
      ) : !data ? (
        <div role="status" className="mt-5">
          <span className="sr-only">Loading glucose trend</span>
          <Skeleton className="w-full" style={{ height: CHART_HEIGHT }} />
        </div>
      ) : (
        <TrendChart trends={data} />
      )}
    </Card>
  );
}

function TrendChart({ trends }: { trends: TrendsReport }) {
  const recorded = trends.points.filter((point) => point.average !== null);
  if (recorded.length === 0) {
    return (
      <EmptyState
        icon={ChartLine}
        title="No readings for this period."
        description="Add readings to see your glucose trend."
        className="flex-1"
      />
    );
  }

  const averages = recorded.map((point) => point.average!);
  // Ticks every 20 mg/dl around the real values, with a little headroom.
  const low = Math.max(0, Math.floor((Math.min(...averages) - 10) / 20) * 20);
  const high = Math.ceil((Math.max(...averages) + 10) / 20) * 20;
  const ticks = Array.from({ length: (high - low) / 20 + 1 }, (_, index) => low + index * 20);

  return (
    <figure className="mt-5 -ml-2 min-w-0 flex-1" aria-labelledby="trend-caption">
      <figcaption id="trend-caption" className="sr-only">
        Daily average glucose, {formatDateRange(trends.startDate, trends.endDate)}.{' '}
        {recorded.length} of {trends.points.length} days have readings.
      </figcaption>
      {/* The chart is visual only; the table below gives screen readers the same values. */}
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <AreaChart data={trends.points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
            <XAxis
              dataKey="date"
              tickFormatter={formatShortDate}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
              // Shows the first and last dates and as many in between as fit without overlapping.
              interval="preserveStartEnd"
              minTickGap={24}
              tickMargin={8}
            />
            <YAxis
              domain={[low, high]}
              ticks={ticks}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
              width={44}
            />
            <Tooltip content={TrendTooltip} cursor={{ stroke: 'var(--border)' }} />
            <Area
              type="linear"
              dataKey="average"
              connectNulls={false}
              stroke="var(--chart-line)"
              strokeWidth={2}
              fill="var(--chart-fill)"
              fillOpacity={0.06}
              dot={{ r: 3.5, fill: 'var(--card)', stroke: 'var(--chart-line)', strokeWidth: 2 }}
              activeDot={{ r: 5, fill: 'var(--chart-line)', stroke: 'var(--card)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {/* sr-only goes on a wrapper: a table ignores the 1px width and would widen the page. */}
      <div className="sr-only">
        <table>
          <caption>Daily glucose values</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Average</th>
              <th scope="col">Highest</th>
              <th scope="col">Lowest</th>
              <th scope="col">Readings</th>
            </tr>
          </thead>
          <tbody>
            {trends.points.map((point) => (
              <tr key={point.date}>
                <th scope="row">{formatFullDate(point.date)}</th>
                {point.count === 0 ? (
                  <td colSpan={4}>No readings</td>
                ) : (
                  <>
                    <td>{formatAverage(point.average)} mg/dl</td>
                    <td>{formatGlucose(point.highest)} mg/dl</td>
                    <td>{formatGlucose(point.lowest)} mg/dl</td>
                    <td>{point.count}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
