import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** Shared look for text inputs and native selects. */
export const fieldClassName =
  'h-11 w-full rounded-lg border border-input bg-card px-3 text-[15px] text-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70 aria-invalid:border-destructive';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(fieldClassName, className)} {...props} />;
}

export function Label({ className, ...props }: ComponentProps<'label'>) {
  return <label className={cn('text-sm font-semibold text-foreground', className)} {...props} />;
}
