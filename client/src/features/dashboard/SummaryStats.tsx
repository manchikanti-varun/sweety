import { Card } from '@/components/ui/card';
import { formatAverage, formatGlucose } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ReportSummary } from '@/types/api';

interface SummaryStatsProps {
  summary: ReportSummary;
  /** Daily view: show "3 of 4" with a progress bar. Without it, the plain reading count is shown. */
  maxReadings?: number;
  className?: string;
}

// Cell borders: a 2x2 grid on small screens, one row with vertical dividers from lg.
const CELL_BORDERS = [
  '',
  'border-l',
  'border-t lg:border-t-0 lg:border-l',
  'border-t border-l lg:border-t-0',
];

export function SummaryStats({ summary, maxReadings, className }: SummaryStatsProps) {
  const cells = [
    {
      label: 'Average',
      value: formatAverage(summary.average),
      unit: 'mg/dl',
      hasValue: summary.average !== null,
    },
    {
      label: 'Highest',
      value: formatGlucose(summary.highest),
      unit: 'mg/dl',
      hasValue: summary.highest !== null,
    },
    {
      label: 'Lowest',
      value: formatGlucose(summary.lowest),
      unit: 'mg/dl',
      hasValue: summary.lowest !== null,
    },
  ];

  return (
    <Card aria-label="Summary" className={cn('grid grid-cols-2 lg:grid-cols-4', className)}>
      {cells.map((cell, index) => (
        <div key={cell.label} className={cn('min-w-0 p-5 md:px-6 md:py-6', CELL_BORDERS[index])}>
          <p className="text-sm font-medium text-muted-foreground">{cell.label}</p>
          <p className="mt-2 flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[28px] leading-none font-semibold tabular-nums md:text-[34px]">
              {cell.value}
            </span>
            {cell.hasValue && <span className="text-sm text-muted-foreground">{cell.unit}</span>}
          </p>
        </div>
      ))}

      <div className={cn('min-w-0 p-5 md:px-6 md:py-6', CELL_BORDERS[3])}>
        <p className="text-sm font-medium text-muted-foreground">Recorded</p>
        {maxReadings ? (
          <>
            <p className="mt-2 flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[28px] leading-none font-semibold tabular-nums md:text-[34px]">
                {summary.count}
              </span>
              <span className="text-sm text-muted-foreground">of {maxReadings}</span>
            </p>
            <div
              role="img"
              aria-label={`${summary.count} of ${maxReadings} readings recorded`}
              className="mt-3 flex gap-1"
            >
              {Array.from({ length: maxReadings }, (_, index) => (
                <span
                  key={index}
                  className={cn(
                    'h-1.5 flex-1 rounded-full',
                    index < summary.count ? 'bg-primary' : 'bg-accent',
                  )}
                />
              ))}
            </div>
          </>
        ) : (
          <p className="mt-2 flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[28px] leading-none font-semibold tabular-nums md:text-[34px]">
              {summary.count}
            </span>
            <span className="text-sm text-muted-foreground">
              {summary.count === 1 ? 'reading' : 'readings'}
            </span>
          </p>
        )}
      </div>
    </Card>
  );
}
