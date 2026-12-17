import { ChevronLeft, ChevronRight, History, Plus, SearchX } from 'lucide-react';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingState } from '@/components/common/LoadingState';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ReadingFilters, type FilterValues } from '@/features/readings/ReadingFilters';
import { ReadingHistoryList } from '@/features/readings/ReadingHistoryList';
import { useReadingDialogs } from '@/features/readings/useReadingDialogs';
import { useReadingHistory } from '@/features/readings/useReadings';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { usePageTitle } from '@/hooks/usePageTitle';
import { isISODate, todayISO } from '@/lib/dates';
import { isReadingSlot } from '@/lib/readings';

const PAGE_SIZE = 20;
const usableDate = (value: string) =>
  isISODate(value) && value >= '1900-01-01' ? value : undefined;

export function HistoryPage() {
  usePageTitle('Reading history');
  const [searchParams, setSearchParams] = useSearchParams();
  const { openCreate, openEdit, openDelete, dialogs } = useReadingDialogs();

  // Filters and page live in the URL: refresh, back/forward and shared links all keep them.
  const pageParam = searchParams.get('page') ?? '';
  const page = /^[1-9]\d*$/.test(pageParam) ? Number(pageParam) : 1;
  const values: FilterValues = {
    startDate: searchParams.get('startDate') ?? '',
    endDate: searchParams.get('endDate') ?? '',
    timeSlot: searchParams.get('timeSlot') ?? '',
  };
  // Typing a date fires several changes; wait until it settles before asking the server.
  const startDate = useDebouncedValue(values.startDate);
  const endDate = useDebouncedValue(values.endDate);
  const datesSettled = startDate === values.startDate && endDate === values.endDate;
  const rangeError =
    values.startDate && values.endDate && values.startDate > values.endDate
      ? 'The start date must be on or before the end date.'
      : null;
  const timeSlot = isReadingSlot(values.timeSlot) ? values.timeSlot : undefined;
  const filtered = Boolean(values.startDate || values.endDate || timeSlot);

  const history = useReadingHistory(
    {
      page,
      limit: PAGE_SIZE,
      startDate: usableDate(startDate),
      endDate: usableDate(endDate),
      timeSlot,
    },
    { enabled: datesSettled && !rangeError },
  );

  const updateParams = (next: FilterValues, nextPage = 1) => {
    const params: Record<string, string> = {};
    if (next.startDate) params.startDate = next.startDate;
    if (next.endDate) params.endDate = next.endDate;
    if (next.timeSlot) params.timeSlot = next.timeSlot;
    if (nextPage > 1) params.page = String(nextPage);
    setSearchParams(params, { replace: true });
  };
  const clearFilters = () => updateParams({ startDate: '', endDate: '', timeSlot: '' });

  // Deleting the last reading on a page, or narrower filters, can leave the page number past the end.
  const totalPages = history.data?.pagination.totalPages;
  useEffect(() => {
    if (totalPages !== undefined && page > Math.max(totalPages, 1)) {
      updateParams(values, Math.max(totalPages, 1));
    }
  });

  const data = history.data;
  const firstShown = data ? (data.pagination.page - 1) * data.pagination.limit + 1 : 0;
  const lastShown = data ? firstShown + data.readings.length - 1 : 0;

  return (
    <div className="space-y-6 md:space-y-8">
      <PageHeader
        title="Reading history"
        description="View and manage your previous glucose readings."
        actions={
          <Button className="w-full sm:w-auto" onClick={() => openCreate(todayISO())}>
            <Plus aria-hidden="true" />
            Add reading
          </Button>
        }
      />

      <ReadingFilters
        values={values}
        onChange={(next) => updateParams(next)}
        onClear={clearFilters}
        rangeError={rangeError}
      />

      <Card aria-label="Readings" aria-busy={history.isFetching} className="overflow-hidden">
        {rangeError ? (
          <EmptyState
            icon={SearchX}
            title="Check the date range"
            description="Choose a start date that is on or before the end date."
          />
        ) : history.isError && !data ? (
          <ErrorState
            title="We couldn't load your readings."
            message={history.error.message}
            onRetry={() => void history.refetch()}
          />
        ) : !data ? (
          <LoadingState label="Loading readings" rows={5} />
        ) : data.readings.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={SearchX}
              title="No readings match your filters."
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={History}
              title="No readings yet."
              description="Add your first glucose reading to get started."
              action={
                <Button onClick={() => openCreate(todayISO())}>
                  <Plus aria-hidden="true" />
                  Add reading
                </Button>
              }
            />
          )
        ) : (
          <>
            <div
              className={history.isPlaceholderData ? 'opacity-60 transition-opacity' : undefined}
            >
              <ReadingHistoryList
                readings={data.readings}
                onEdit={openEdit}
                onDelete={openDelete}
              />
            </div>
            <nav
              aria-label="Pagination"
              className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:px-6"
            >
              <p className="text-sm text-muted-foreground" aria-live="polite">
                Showing {firstShown}–{lastShown} of {data.pagination.total}{' '}
                {data.pagination.total === 1 ? 'reading' : 'readings'}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!data.pagination.hasPreviousPage}
                  onClick={() => updateParams(values, page - 1)}
                >
                  <ChevronLeft aria-hidden="true" />
                  Previous
                </Button>
                <span className="px-1 text-sm whitespace-nowrap text-muted-foreground">
                  Page {data.pagination.page} of {Math.max(data.pagination.totalPages, 1)}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!data.pagination.hasNextPage}
                  onClick={() => updateParams(values, page + 1)}
                >
                  Next
                  <ChevronRight aria-hidden="true" />
                </Button>
              </div>
            </nav>
          </>
        )}
      </Card>

      {dialogs}
    </div>
  );
}
