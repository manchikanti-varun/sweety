import { FileText } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { PreviewNotice } from '@/components/common/PreviewNotice';
import { Card } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SummaryStats } from '@/features/dashboard/SummaryStats';
import { usePageTitle } from '@/hooks/usePageTitle';
import { todayISO } from '@/lib/dates';

const REPORTS = [
  { value: 'daily', label: 'Daily', description: 'The selected day.' },
  {
    value: 'mtd',
    label: 'Month to date',
    description: 'From the 1st of the month to the selected day.',
  },
  {
    value: 'monthly',
    label: 'Previous month',
    description: 'The whole calendar month before the selected day.',
  },
];

const EMPTY_SUMMARY = { highest: null, lowest: null, average: null, count: 0 };

export function ReportsPage() {
  usePageTitle('Reports');
  return (
    <div className="space-y-6 md:space-y-8">
      <PageHeader
        title="Reports"
        description="Highest, lowest and average readings for a day or a month."
      />
      <PreviewNotice>Layout preview. Reports are not connected to your readings yet.</PreviewNotice>

      <Card aria-label="Report date" className="flex flex-col gap-1.5 p-5 sm:max-w-xs md:p-6">
        <Label htmlFor="report-date">Selected date</Label>
        <Input id="report-date" type="date" defaultValue={todayISO()} max={todayISO()} disabled />
      </Card>

      <Tabs defaultValue="daily" className="space-y-5">
        <TabsList aria-label="Report type">
          {REPORTS.map((report) => (
            <TabsTrigger key={report.value} value={report.value}>
              {report.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {REPORTS.map((report) => (
          <TabsContent key={report.value} value={report.value} className="space-y-5">
            <p className="text-sm text-muted-foreground">{report.description}</p>
            <SummaryStats summary={EMPTY_SUMMARY} />
            <Card aria-label={`${report.label} details`}>
              <EmptyState
                icon={FileText}
                title="No readings for this report"
                description="Once you record readings, the details for this period appear here."
              />
            </Card>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
