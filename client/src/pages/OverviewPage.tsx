import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PageHeader } from '@/components/common/PageHeader';
import { PreviewNotice } from '@/components/common/PreviewNotice';
import { Button } from '@/components/ui/button';
import { getPreviewDailyReport, getPreviewTrends } from '@/dev/previewData';
import { useCurrentUser } from '@/features/auth/useAuth';
import { DailyReadings } from '@/features/dashboard/DailyReadings';
import { DateNavigator } from '@/features/dashboard/DateNavigator';
import { GlucoseTrend } from '@/features/dashboard/GlucoseTrend';
import { SummaryStats } from '@/features/dashboard/SummaryStats';
import { usePageTitle } from '@/hooks/usePageTitle';
import { formatShortDate, greetingFor, isISODate, todayISO } from '@/lib/dates';
import { firstNameOf } from '@/lib/format';
import { MAX_READINGS_PER_DAY, READING_SLOTS } from '@/lib/readings';
import type { DailyReport, DailyReportReading, TrendPeriod, TrendsReport } from '@/types/api';

// Readings are connected in Part 7 and reports in Part 8. Until then the overview shows
// honest empty states. Sample data is a development-only aid for design review,
// opened explicitly with /dashboard?preview=sample. It is removed from production builds.
function loadDashboard(
  date: string,
  period: TrendPeriod,
  showSample: boolean,
): { daily: DailyReport; trends: TrendsReport } {
  if (import.meta.env.DEV && showSample) {
    return { daily: getPreviewDailyReport(date), trends: getPreviewTrends(date, period) };
  }
  return {
    daily: {
      reportType: 'DAILY',
      selectedDate: date,
      startDate: date,
      endDate: date,
      summary: { highest: null, lowest: null, average: null, count: 0 },
      readings: [],
    },
    trends: { period, startDate: date, endDate: date, points: [] },
  };
}

const notAvailableYet = (action: string) => toast.info(`${action} is not available yet.`);

export function OverviewPage() {
  usePageTitle('Overview');
  const today = todayISO();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('date') ?? '';
  // The selected day lives in the URL (?date=), so refresh and sharing keep it. Future or invalid dates fall back to today.
  const date = isISODate(requested) && requested <= today ? requested : today;
  const [period, setPeriod] = useState<TrendPeriod>('7d');
  const [readingToDelete, setReadingToDelete] = useState<DailyReportReading | null>(null);

  const { data: user } = useCurrentUser();
  const showSample = import.meta.env.DEV && searchParams.get('preview') === 'sample';
  const { daily, trends } = loadDashboard(date, period, showSample);
  const firstName = user ? firstNameOf(user.name) : '';
  const selectDate = (next: string) => {
    const params: Record<string, string> = next === today ? {} : { date: next };
    if (showSample) params.preview = 'sample';
    setSearchParams(params, { replace: true });
  };
  const deleteLabel = READING_SLOTS.find((s) => s.slot === readingToDelete?.timeSlot)?.label;

  return (
    <div className="space-y-6 md:space-y-8">
      <PageHeader
        title={firstName ? `${greetingFor()}, ${firstName}` : greetingFor()}
        description={<DateNavigator date={date} maxDate={today} onChange={selectDate} />}
        actions={
          <Button className="w-full sm:w-auto" onClick={() => notAvailableYet('Adding readings')}>
            <Plus aria-hidden="true" />
            Add reading
          </Button>
        }
      />

      <PreviewNotice>
        {showSample
          ? 'Development preview with sample readings. Nothing here is real patient data.'
          : 'Reading entry is not connected yet. Your readings will appear here once it is.'}
      </PreviewNotice>

      <SummaryStats summary={daily.summary} maxReadings={MAX_READINGS_PER_DAY} />

      <div className="grid gap-6 lg:grid-cols-[45fr_55fr]">
        <DailyReadings
          title={date === today ? "Today's readings" : `Readings for ${formatShortDate(date)}`}
          readings={daily.readings}
          onAdd={() => notAvailableYet('Adding readings')}
          onEdit={() => notAvailableYet('Editing readings')}
          onDelete={setReadingToDelete}
        />
        <GlucoseTrend trends={trends} period={period} onPeriodChange={setPeriod} />
      </div>

      <ConfirmDialog
        open={readingToDelete !== null}
        onOpenChange={(open) => !open && setReadingToDelete(null)}
        title="Delete this reading?"
        description={
          readingToDelete
            ? `Your ${deleteLabel} reading of ${readingToDelete.value} mg/dl will be permanently removed.`
            : ''
        }
        confirmLabel="Delete reading"
        destructive
        onConfirm={() => notAvailableYet('Deleting readings')}
      />
    </div>
  );
}
