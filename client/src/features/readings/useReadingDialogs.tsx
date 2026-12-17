import { format, parseISO } from 'date-fns';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { ApiError } from '@/lib/api';
import { slotLabel } from '@/lib/readings';
import type { DailyReportReading, ReadingSlot } from '@/types/api';
import { ReadingDialog, type ReadingDialogState } from './ReadingDialog';
import { useDeleteReading } from './useReadings';

/**
 * Add, edit and delete dialogs for any page that lists readings. The page calls
 * the open functions and renders `dialogs` once.
 */
export function useReadingDialogs() {
  const [formState, setFormState] = useState<ReadingDialogState | null>(null);
  const [readingToDelete, setReadingToDelete] = useState<DailyReportReading | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteMutation = useDeleteReading();

  const closeDelete = () => {
    setReadingToDelete(null);
    setDeleteError(null);
  };

  const confirmDelete = () => {
    if (!readingToDelete || deleteMutation.isPending) return;
    setDeleteError(null);
    deleteMutation.mutate(readingToDelete.id, {
      onSuccess: () => {
        toast.success('Reading deleted.');
        closeDelete();
      },
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'READING_NOT_FOUND') {
          // Already gone (for example deleted in another tab): the goal is met.
          toast.info('This reading had already been deleted.');
          closeDelete();
          return;
        }
        setDeleteError(error.message);
      },
    });
  };

  const dialogs = (
    <>
      <ReadingDialog state={formState} onClose={() => setFormState(null)} />
      <ConfirmDialog
        open={readingToDelete !== null}
        onOpenChange={(open) => !open && closeDelete()}
        title="Delete reading?"
        description={
          readingToDelete
            ? `Are you sure you want to delete the ${slotLabel(readingToDelete.timeSlot)} reading of ${readingToDelete.value} mg/dl recorded on ${format(parseISO(readingToDelete.date), 'd MMMM yyyy')}? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete reading"
        pendingLabel="Deleting…"
        destructive
        pending={deleteMutation.isPending}
        errorMessage={deleteError}
        onConfirm={confirmDelete}
      />
    </>
  );

  return {
    openCreate: (date: string, slot?: ReadingSlot) => setFormState({ mode: 'create', date, slot }),
    openEdit: (reading: DailyReportReading) => setFormState({ mode: 'edit', reading }),
    openDelete: (reading: DailyReportReading) => setReadingToDelete(reading),
    dialogs,
  };
}
