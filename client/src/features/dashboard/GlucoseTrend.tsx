import type { UseQueryResult } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { ErrorState } from '@/components/common/ErrorState';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { TrendPeriod, TrendsReport } from '@/types/api';

const PERIODS: { value: TrendPeriod; label: string; shortLabel: string }[] = [
  { value: '7d', label: 'Last 7 days', shortLabel: '7 days' },
  { value: '30d', label: 'Last 30 days', shortLabel: '30 days' },
  { value: 'mtd', label: 'Month to date', shortLabel: 'This month' },
];

// Recharts is large, so the chart itself loads separately; the card and its
// controls render straight away with a same-sized placeholder.
const TrendChart = lazy(() => import('./TrendChart'));
const CHART_HEIGHT = 260;

interface GlucoseTrendProps {
  trends: UseQueryResult<TrendsReport>;
  title?: string;
  /** Shows the Last 7 days / Last 30 days / Month to date switch when given. */
  period?: TrendPeriod;
  onPeriodChange?: (period: TrendPeriod) => void;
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
        <ChartPlaceholder />
      ) : (
        <Suspense fallback={<ChartPlaceholder />}>
          <TrendChart trends={data} />
        </Suspense>
      )}
    </Card>
  );
}

function ChartPlaceholder() {
  return (
    <div role="status" className="mt-5">
      <span className="sr-only">Loading glucose trend</span>
      <Skeleton className="w-full" style={{ height: CHART_HEIGHT }} />
    </div>
  );
}
