import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DateNavigator } from '@/features/dashboard/DateNavigator';
import { DailyReportPanel, RangeReportPanel } from '@/features/reports/ReportPanels';
import { usePageTitle } from '@/hooks/usePageTitle';
import { isISODate, todayISO } from '@/lib/dates';

const REPORT_TYPES = [
  { value: 'daily', label: 'Daily' },
  { value: 'mtd', label: 'Month to date' },
  { value: 'monthly', label: 'Previous month' },
] as const;
type ReportType = (typeof REPORT_TYPES)[number]['value'];

const isReportType = (value: string | null): value is ReportType =>
  REPORT_TYPES.some((type) => type.value === value);

export function ReportsPage() {
  usePageTitle('Reports');
  const today = todayISO();
  const [searchParams, setSearchParams] = useSearchParams();
  // Report type and date live in the URL (?type=mtd&date=2026-10-15), so refresh keeps them.
  // Anything invalid falls back to the daily report for today.
  const typeParam = searchParams.get('type');
  const type: ReportType = isReportType(typeParam) ? typeParam : 'daily';
  const dateParam = searchParams.get('date') ?? '';
  const date =
    isISODate(dateParam) && dateParam >= '1900-01-01' && dateParam <= today ? dateParam : today;

  const update = (next: { type?: ReportType; date?: string }) => {
    const nextType = next.type ?? type;
    const nextDate = next.date ?? date;
    const params: Record<string, string> = {};
    if (nextType !== 'daily') params.type = nextType;
    if (nextDate !== today) params.date = nextDate;
    setSearchParams(params, { replace: true });
  };

  return (
    <div className="space-y-6 md:space-y-8">
      <PageHeader title="Reports" description="Review your glucose readings over time." />

      {/* Only the active tab is mounted, so hidden reports are never requested. */}
      <Tabs
        value={type}
        onValueChange={(value) => isReportType(value) && update({ type: value })}
        className="space-y-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <DateNavigator date={date} maxDate={today} onChange={(next) => update({ date: next })} />
          <TabsList
            aria-label="Report type"
            className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto"
          >
            {REPORT_TYPES.map((report) => (
              <TabsTrigger
                key={report.value}
                value={report.value}
                className="px-1.5 text-[13px] whitespace-nowrap sm:px-4 sm:text-sm"
              >
                {report.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="daily">
          <DailyReportPanel date={date} />
        </TabsContent>
        <TabsContent value="mtd">
          <RangeReportPanel type="mtd" date={date} />
        </TabsContent>
        <TabsContent value="monthly">
          <RangeReportPanel type="monthly" date={date} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
