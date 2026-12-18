import { ChartLine } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { EmptyState } from '@/components/common/EmptyState';
import { formatDateRange, formatFullDate, formatShortDate } from '@/lib/dates';
import { formatAverage, formatGlucose } from '@/lib/format';
import type { TrendPoint, TrendsReport } from '@/types/api';

const CHART_HEIGHT = 260; // keep in step with the placeholder in GlucoseTrend.tsx

function TrendTooltip({ active, payload }: TooltipContentProps) {
  const point = payload?.[0]?.payload as TrendPoint | undefined;
  if (!active || !point || point.average === null) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold">{formatFullDate(point.date)}</p>
      <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-3 tabular-nums">
        <dt className="text-muted-foreground">Average</dt>
        <dd>{formatAverage(point.average)} mg/dl</dd>
        <dt className="text-muted-foreground">Highest</dt>
        <dd>{point.highest} mg/dl</dd>
        <dt className="text-muted-foreground">Lowest</dt>
        <dd>{point.lowest} mg/dl</dd>
        <dt className="text-muted-foreground">Readings</dt>
        <dd>{point.count}</dd>
      </dl>
    </div>
  );
}

export default function TrendChart({ trends }: { trends: TrendsReport }) {
  const recorded = trends.points.filter((point) => point.average !== null);
  if (recorded.length === 0) {
    return (
      <EmptyState
        icon={ChartLine}
        title="No readings for this period."
        description="Add readings to see your glucose trend."
        className="flex-1"
      />
    );
  }

  const averages = recorded.map((point) => point.average!);
  // Ticks every 20 mg/dl around the real values, with a little headroom.
  const low = Math.max(0, Math.floor((Math.min(...averages) - 10) / 20) * 20);
  const high = Math.ceil((Math.max(...averages) + 10) / 20) * 20;
  const ticks = Array.from({ length: (high - low) / 20 + 1 }, (_, index) => low + index * 20);

  return (
    <figure className="mt-5 -ml-2 min-w-0 flex-1" aria-labelledby="trend-caption">
      <figcaption id="trend-caption" className="sr-only">
        Daily average glucose, {formatDateRange(trends.startDate, trends.endDate)}.{' '}
        {recorded.length} of {trends.points.length} days have readings.
      </figcaption>
      {/* The chart is visual only; the table below gives screen readers the same values. */}
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <AreaChart data={trends.points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
            <XAxis
              dataKey="date"
              tickFormatter={formatShortDate}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
              // Shows the first and last dates and as many in between as fit without overlapping.
              interval="preserveStartEnd"
              minTickGap={24}
              tickMargin={8}
            />
            <YAxis
              domain={[low, high]}
              ticks={ticks}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
              width={44}
            />
            <Tooltip content={TrendTooltip} cursor={{ stroke: 'var(--border)' }} />
            <Area
              type="linear"
              dataKey="average"
              connectNulls={false}
              stroke="var(--chart-line)"
              strokeWidth={2}
              fill="var(--chart-fill)"
              fillOpacity={0.06}
              dot={{ r: 3.5, fill: 'var(--card)', stroke: 'var(--chart-line)', strokeWidth: 2 }}
              activeDot={{ r: 5, fill: 'var(--chart-line)', stroke: 'var(--card)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {/* sr-only goes on a wrapper: a table ignores the 1px width and would widen the page. */}
      <div className="sr-only">
        <table>
          <caption>Daily glucose values</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Average</th>
              <th scope="col">Highest</th>
              <th scope="col">Lowest</th>
              <th scope="col">Readings</th>
            </tr>
          </thead>
          <tbody>
            {trends.points.map((point) => (
              <tr key={point.date}>
                <th scope="row">{formatFullDate(point.date)}</th>
                {point.count === 0 ? (
                  <td colSpan={4}>No readings</td>
                ) : (
                  <>
                    <td>{formatAverage(point.average)} mg/dl</td>
                    <td>{formatGlucose(point.highest)} mg/dl</td>
                    <td>{formatGlucose(point.lowest)} mg/dl</td>
                    <td>{point.count}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
