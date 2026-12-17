import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PageHeader } from '@/components/common/PageHeader';
import { PreviewNotice } from '@/components/common/PreviewNotice';
import { Button } from '@/components/ui/button';
import {
  getPreviewDailyReport,
  getPreviewTrends,
  notifyPreviewAction,
  previewUser,
} from '@/dev/previewData';
import { DailyReadings } from '@/features/dashboard/DailyReadings';
import { DateNavigator } from '@/features/dashboard/DateNavigator';
import { GlucoseTrend } from '@/features/dashboard/GlucoseTrend';
import { SummaryStats } from '@/features/dashboard/SummaryStats';
import { usePageTitle } from '@/hooks/usePageTitle';
import { formatShortDate, greetingFor, isISODate, todayISO } from '@/lib/dates';
import { firstNameOf } from '@/lib/format';
import { MAX_READINGS_PER_DAY, READING_SLOTS } from '@/lib/readings';
import type { DailyReport, DailyReportReading, TrendPeriod, TrendsReport } from '@/types/api';

const IS_PREVIEW = import.meta.env.DEV;

// Until Part 8 connects the reports API, production shows honest empty states
// and development shows the fictional preview data.
function loadDashboard(
  date: string,
  period: TrendPeriod,
): { daily: DailyReport; trends: TrendsReport } {
  if (IS_PREVIEW)
    return { daily: getPreviewDailyReport(date), trends: getPreviewTrends(date, period) };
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

const notConnected = (action: string) => (IS_PREVIEW ? notifyPreviewAction(action) : undefined);

export function OverviewPage() {
  usePageTitle('Overview');
  const today = todayISO();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('date') ?? '';
  // The selected day lives in the URL (?date=), so refresh and sharing keep it. Future or invalid dates fall back to today.
  const date = isISODate(requested) && requested <= today ? requested : today;
  const [period, setPeriod] = useState<TrendPeriod>('7d');
  const [readingToDelete, setReadingToDelete] = useState<DailyReportReading | null>(null);

  const { daily, trends } = loadDashboard(date, period);
  const firstName = IS_PREVIEW ? firstNameOf(previewUser.name) : '';
  const selectDate = (next: string) =>
    setSearchParams(next === today ? {} : { date: next }, { replace: true });
  const deleteLabel = READING_SLOTS.find((s) => s.slot === readingToDelete?.timeSlot)?.label;

  return (
    <div className="space-y-6 md:space-y-8">
      <PageHeader
        title={firstName ? `${greetingFor()}, ${firstName}` : greetingFor()}
        description={<DateNavigator date={date} maxDate={today} onChange={selectDate} />}
        actions={
          <Button className="w-full sm:w-auto" onClick={() => notConnected('Adding readings')}>
            <Plus aria-hidden="true" />
            Add reading
          </Button>
        }
      />

      {IS_PREVIEW && (
        <PreviewNotice>
          Development preview with sample readings. Nothing here is real patient data.
        </PreviewNotice>
      )}

      <SummaryStats summary={daily.summary} maxReadings={MAX_READINGS_PER_DAY} />

      <div className="grid gap-6 lg:grid-cols-[45fr_55fr]">
        <DailyReadings
          title={date === today ? "Today's readings" : `Readings for ${formatShortDate(date)}`}
          readings={daily.readings}
          onAdd={() => notConnected('Adding readings')}
          onEdit={() => notConnected('Editing readings')}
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
        onConfirm={() => notConnected('Deleting readings')}
      />
    </div>
  );
}
