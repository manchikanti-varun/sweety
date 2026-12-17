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
import { Card } from '@/components/ui/card';
import { formatLongDate, formatShortDate } from '@/lib/dates';
import { formatAverage } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { TrendPeriod, TrendPoint, TrendsReport } from '@/types/api';

const PERIODS: { value: TrendPeriod; label: string; shortLabel: string }[] = [
  { value: '7d', label: 'Last 7 days', shortLabel: '7 days' },
  { value: '30d', label: 'Last 30 days', shortLabel: '30 days' },
  { value: 'mtd', label: 'Month to date', shortLabel: 'This month' },
];

interface GlucoseTrendProps {
  /** null until the trends API is connected (Part 8): shows a pending state, never invented values. */
  trends: TrendsReport | null;
  period?: TrendPeriod;
  onPeriodChange?: (period: TrendPeriod) => void;
}

function TrendTooltip({ active, payload }: TooltipContentProps) {
  const point = payload?.[0]?.payload as TrendPoint | undefined;
  if (!active || !point || point.average === null) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold">{formatShortDate(point.date)}</p>
      <p className="tabular-nums">Average {formatAverage(point.average)} mg/dl</p>
      <p className="text-muted-foreground tabular-nums">
        {point.lowest}–{point.highest} mg/dl · {point.count}{' '}
        {point.count === 1 ? 'reading' : 'readings'}
      </p>
    </div>
  );
}

export function GlucoseTrend({ trends, period = '7d', onPeriodChange }: GlucoseTrendProps) {
  const averages = (trends?.points ?? []).flatMap((point) =>
    point.average === null ? [] : [point.average],
  );
  const hasData = averages.length > 0;
  // Evenly spaced ticks every 20 mg/dl, with some headroom around the data.
  const low = Math.floor((Math.min(...averages) - 10) / 20) * 20;
  const high = Math.ceil((Math.max(...averages) + 10) / 20) * 20;
  const ticks = Array.from({ length: (high - low) / 20 + 1 }, (_, index) => low + index * 20);

  return (
    <Card aria-labelledby="glucose-trend-title" className="flex min-w-0 flex-col p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="glucose-trend-title" className="text-[21px] font-semibold md:text-[22px]">
            Glucose trend
          </h2>
          <p className="text-sm text-muted-foreground">Daily average · mg/dl</p>
        </div>
        {trends && onPeriodChange && (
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

      {trends && hasData ? (
        <figure className="mt-5 -ml-2 min-w-0 flex-1">
          <figcaption className="sr-only">
            Daily average glucose from {formatLongDate(trends.startDate)} to{' '}
            {formatLongDate(trends.endDate)}. {averages.length} of {trends.points.length} days have
            readings, with daily averages from {formatAverage(Math.min(...averages))} to{' '}
            {formatAverage(Math.max(...averages))} mg/dl.
          </figcaption>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={trends.points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
              <XAxis
                dataKey="date"
                tickFormatter={formatShortDate}
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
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
              {/* connectNulls is off: days without readings stay as visible gaps. */}
              <Area
                type="linear"
                dataKey="average"
                connectNulls={false}
                stroke="var(--chart-line)"
                strokeWidth={2}
                fill="var(--chart-fill)"
                fillOpacity={0.06}
                dot={{ r: 3.5, fill: 'var(--card)', stroke: 'var(--chart-line)', strokeWidth: 2 }}
                activeDot={{
                  r: 5,
                  fill: 'var(--chart-line)',
                  stroke: 'var(--card)',
                  strokeWidth: 2,
                }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </figure>
      ) : (
        <EmptyState
          icon={ChartLine}
          title={trends ? 'No readings in this period' : 'Trend chart coming soon'}
          description={
            trends
              ? 'Your daily averages will appear here once you add readings.'
              : 'Your daily averages will be charted here in the next update.'
          }
          className="flex-1"
        />
      )}
    </Card>
  );
}
