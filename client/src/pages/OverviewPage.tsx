import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingState } from '@/components/common/LoadingState';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentUser } from '@/features/auth/useAuth';
import { DailyReadings } from '@/features/dashboard/DailyReadings';
import { DateNavigator } from '@/features/dashboard/DateNavigator';
import { GlucoseTrend } from '@/features/dashboard/GlucoseTrend';
import { SummaryStats } from '@/features/dashboard/SummaryStats';
import { useReadingDialogs } from '@/features/readings/useReadingDialogs';
import { useDailyReport } from '@/features/readings/useReadings';
import { useTrends } from '@/features/reports/useReports';
import { usePageTitle } from '@/hooks/usePageTitle';
import { formatShortDate, greetingFor, isISODate, todayISO } from '@/lib/dates';
import { firstNameOf } from '@/lib/format';
import { MAX_READINGS_PER_DAY, READING_SLOTS } from '@/lib/readings';
import type { TrendPeriod } from '@/types/api';

export function OverviewPage() {
  usePageTitle('Overview');
  const today = todayISO();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('date') ?? '';
  // The selected day lives in the URL (?date=), so refresh and shared links keep it.
  // Invalid or future dates fall back to today.
  const date = isISODate(requested) && requested <= today ? requested : today;
  const { data: user } = useCurrentUser();
  // One request gives both the summary and the day's readings.
  const daily = useDailyReport(date);
  // The chart ends on the selected day, so moving the date moves the chart too.
  const [period, setPeriod] = useState<TrendPeriod>('7d');
  const trends = useTrends(date, period);
  const { openCreate, openEdit, openDelete, dialogs } = useReadingDialogs();

  const selectDate = (next: string) =>
    setSearchParams(next === today ? {} : { date: next }, { replace: true });
  const firstFreeSlot = READING_SLOTS.find(
    ({ slot }) => !daily.data?.readings.some((reading) => reading.timeSlot === slot),
  )?.slot;
  const firstName = user ? firstNameOf(user.name) : '';

  return (
    <div className="space-y-6 md:space-y-8">
      <PageHeader
        title={firstName ? `${greetingFor()}, ${firstName}` : greetingFor()}
        description={<DateNavigator date={date} maxDate={today} onChange={selectDate} />}
        actions={
          <Button
            className="w-full sm:w-auto"
            onClick={() => openCreate(date, daily.data ? firstFreeSlot : undefined)}
          >
            <Plus aria-hidden="true" />
            Add reading
          </Button>
        }
      />

      {daily.isPending ? (
        <Skeleton className="h-[136px] rounded-2xl" aria-hidden="true" />
      ) : daily.isError ? null : (
        <SummaryStats summary={daily.data.summary} maxReadings={MAX_READINGS_PER_DAY} />
      )}

      <div className="grid gap-6 lg:grid-cols-[45fr_55fr]">
        {daily.isPending ? (
          <Card className="p-1">
            <LoadingState label="Loading readings" rows={4} />
          </Card>
        ) : daily.isError ? (
          <Card>
            <ErrorState
              title="We couldn't load your readings."
              message={daily.error.message}
              onRetry={() => void daily.refetch()}
            />
          </Card>
        ) : (
          <DailyReadings
            title={date === today ? "Today's readings" : `Readings for ${formatShortDate(date)}`}
            readings={daily.data.readings}
            onAdd={(slot) => openCreate(date, slot)}
            onEdit={openEdit}
            onDelete={openDelete}
          />
        )}
        <GlucoseTrend trends={trends} period={period} onPeriodChange={setPeriod} />
      </div>

      {dialogs}
    </div>
  );
}
