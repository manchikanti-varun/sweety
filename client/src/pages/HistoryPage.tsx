import { ChevronLeft, ChevronRight, History } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { PreviewNotice } from '@/components/common/PreviewNotice';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { fieldClassName, Input, Label } from '@/components/ui/input';
import { usePageTitle } from '@/hooks/usePageTitle';
import { READING_SLOTS } from '@/lib/readings';

export function HistoryPage() {
  usePageTitle('Reading history');
  return (
    <div className="space-y-6 md:space-y-8">
      <PageHeader
        title="Reading history"
        description="Every reading you have recorded, newest first."
      />
      <PreviewNotice>
        Layout preview. Filters and your reading history are not connected yet.
      </PreviewNotice>

      <Card aria-label="Filters" className="grid gap-4 p-5 sm:grid-cols-3 md:p-6">
        <div className="grid gap-1.5">
          <Label htmlFor="history-from">From</Label>
          <Input id="history-from" type="date" disabled />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="history-to">To</Label>
          <Input id="history-to" type="date" disabled />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="history-slot">Time slot</Label>
          <select id="history-slot" className={fieldClassName} disabled defaultValue="">
            <option value="">All time slots</option>
            {READING_SLOTS.map(({ slot, label }) => (
              <option key={slot} value={slot}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <Card aria-label="Readings">
        <div className="hidden grid-cols-[1fr_1.4fr_1fr_44px] gap-4 border-b border-border px-6 py-3 text-sm font-semibold text-muted-foreground md:grid">
          <span>Date</span>
          <span>Time slot</span>
          <span>Value</span>
          <span className="sr-only">Actions</span>
        </div>
        <EmptyState
          icon={History}
          title="No readings to show"
          description="Readings you add will be listed here, with the newest date first."
        />
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 md:px-6">
          <p className="text-sm text-muted-foreground">Page 1 of 1</p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled>
              <ChevronLeft aria-hidden="true" />
              Previous
            </Button>
            <Button variant="secondary" size="sm" disabled>
              Next
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
