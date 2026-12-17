import { useMutation } from '@tanstack/react-query';
import { Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { csvFileName, downloadCsv, fetchReadingsInRange, readingsToCsv } from './exportCsv';

interface ExportCsvButtonProps {
  startDate: string;
  endDate: string;
  /** The report's reading count. Export is disabled when there is nothing to export. */
  count: number;
}

export function ExportCsvButton({ startDate, endDate, count }: ExportCsvButtonProps) {
  const exportCsv = useMutation({
    mutationFn: () => fetchReadingsInRange(startDate, endDate),
    onSuccess: (readings) => {
      downloadCsv(csvFileName(startDate, endDate), readingsToCsv(readings));
      toast.success(
        `Exported ${readings.length} ${readings.length === 1 ? 'reading' : 'readings'}.`,
      );
    },
    onError: (error) => toast.error('Could not export readings', { description: error.message }),
  });

  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={count === 0 || exportCsv.isPending}
      onClick={() => exportCsv.mutate()}
    >
      {exportCsv.isPending ? (
        <Loader2 className="animate-spin" aria-hidden="true" />
      ) : (
        <Download aria-hidden="true" />
      )}
      {exportCsv.isPending ? 'Exporting…' : 'Export CSV'}
    </Button>
  );
}
