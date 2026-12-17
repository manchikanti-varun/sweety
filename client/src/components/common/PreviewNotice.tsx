import { Info } from 'lucide-react';
import type { ReactNode } from 'react';

/** Marks screens that show sample data or are not connected to the API yet. */
export function PreviewNotice({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-dashed border-warning/50 bg-card px-4 py-2.5 text-sm text-warning">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
