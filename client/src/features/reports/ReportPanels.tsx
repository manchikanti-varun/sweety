import { ArrowRight, FileText } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { GlucoseTrend } from '@/features/dashboard/GlucoseTrend';
import { SummaryStats } from '@/features/dashboard/SummaryStats';
import { useDailyReport } from '@/features/readings/useReadings';
import { SLOT_ICONS } from '@/features/readings/slotIcons';
import { formatDateRange } from '@/lib/dates';
import { READING_SLOTS } from '@/lib/readings';
import type { RangeReportType } from '@/types/api';
import { ExportCsvButton } from './ExportCsvButton';
import { useRangeReport, useTrends } from './useReports';

const overviewLink = (date: string) => `/dashboard?date=${date}`;

function ReportHeading({
  label,
  range,
  actions,
}: {
  label: string;
  range: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <h2 className="text-[22px] font-semibold md:text-[24px]">{range}</h2>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

function ReportLoading() {
  return (
    <div className="space-y-5" role="status">
      <span className="sr-only">Loading report</span>
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-[136px] rounded-2xl" />
      <Skeleton className="h-[300px] rounded-2xl" />
    </div>
  );
}

function ReportError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card>
      <ErrorState title="We couldn't load your report." message={message} onRetry={onRetry} />
    </Card>
  );
}

/** One day's summary and its readings, read-only. Editing happens on the overview. */
export function DailyReportPanel({ date }: { date: string }) {
  // The same query (and cache) as the dashboard, so switching between them costs no request.
  const report = useDailyReport(date);
  if (report.isError)
    return <ReportError message={report.error.message} onRetry={() => void report.refetch()} />;
  if (!report.data) return <ReportLoading />;

  const { summary, readings, startDate, endDate } = report.data;
  return (
    <div className="space-y-5">
      <ReportHeading
        label="Daily report"
        range={formatDateRange(startDate, endDate)}
        actions={
          <>
            <ExportCsvButton startDate={startDate} endDate={endDate} count={summary.count} />
            <Button variant="secondary" size="sm" asChild>
              <Link to={overviewLink(date)}>
                View in overview
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </>
        }
      />
      <SummaryStats summary={summary} />
      <Card aria-labelledby="daily-report-readings" className="p-5 md:p-6">
        <h3 id="daily-report-readings" className="text-[19px] font-semibold">
          Readings
        </h3>
        {readings.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No readings recorded for this date."
            action={
              <Button variant="secondary" asChild>
                <Link to={overviewLink(date)}>Open this date in overview</Link>
              </Button>
            }
          />
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {READING_SLOTS.flatMap(({ slot, label }) => {
              const reading = readings.find((item) => item.timeSlot === slot);
              if (!reading) return [];
              const Icon = SLOT_ICONS[slot];
              return (
                <li key={slot} className="flex min-h-14 items-center gap-3 py-2">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
                    <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
                  <span className="whitespace-nowrap">
                    <span className="text-lg font-semibold tabular-nums">{reading.value}</span>{' '}
                    <span className="text-[13px] text-muted-foreground">mg/dl</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

const RANGE_COPY: Record<RangeReportType, { label: string; empty: string }> = {
  mtd: { label: 'Month to date', empty: 'No readings recorded for this period.' },
  monthly: { label: 'Previous month', empty: 'No readings recorded last month.' },
};

/** Month-to-date or previous month: the server's summary plus a daily chart of the same range. */
export function RangeReportPanel({ type, date }: { type: RangeReportType; date: string }) {
  const report = useRangeReport(type, date);
  const count = report.data?.summary.count ?? 0;
  // The trends API has no "previous month" period, but asking for month-to-date
  // ending on the last day of that month returns exactly that month.
  const chartEndDate = type === 'mtd' ? date : report.data?.endDate;
  const trends = useTrends(chartEndDate, 'mtd', { enabled: count > 0 });

  if (report.isError)
    return <ReportError message={report.error.message} onRetry={() => void report.refetch()} />;
  if (!report.data) return <ReportLoading />;

  const { summary, startDate, endDate } = report.data;
  return (
    <div className="space-y-5">
      <ReportHeading
        label={RANGE_COPY[type].label}
        range={formatDateRange(startDate, endDate)}
        actions={<ExportCsvButton startDate={startDate} endDate={endDate} count={summary.count} />}
      />
      <SummaryStats summary={summary} />
      {count === 0 ? (
        <Card>
          <EmptyState
            icon={FileText}
            title={RANGE_COPY[type].empty}
            description="Readings you add will be summarised here."
          />
        </Card>
      ) : (
        <GlucoseTrend trends={trends} title="Daily averages" />
      )}
    </div>
  );
}
