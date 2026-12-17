import { Skeleton } from '@/components/ui/skeleton';

interface LoadingStateProps {
  /** Read by screen readers, for example "Loading readings". */
  label?: string;
  rows?: number;
}

export function LoadingState({ label = 'Loading', rows = 3 }: LoadingStateProps) {
  return (
    <div role="status" className="space-y-3 p-5">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-12 w-full" />
      ))}
    </div>
  );
}
