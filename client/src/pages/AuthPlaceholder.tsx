import { Link } from 'react-router';
import { usePageTitle } from '@/hooks/usePageTitle';

interface AuthPlaceholderProps {
  title: string;
  description: string;
  pageTitle: string;
  switchPrompt: string;
  switchLabel: string;
  switchTo: string;
}

/** Shared shell for the sign-in and sign-up pages. The real forms are added in Part 6. */
export function AuthPlaceholder({
  title,
  description,
  pageTitle,
  switchPrompt,
  switchLabel,
  switchTo,
}: AuthPlaceholderProps) {
  usePageTitle(pageTitle);
  return (
    <div className="space-y-6">
      <div className="space-y-1.5 text-center">
        <h1 className="text-[28px] font-semibold">{title}</h1>
        <p className="text-muted-foreground">{description}</p>
      </div>
      <div className="rounded-xl border border-dashed border-border bg-muted px-4 py-8 text-center text-sm text-muted-foreground">
        Form not available yet.
      </div>
      <p className="text-center text-sm text-muted-foreground">
        {switchPrompt}{' '}
        <Link
          to={switchTo}
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          {switchLabel}
        </Link>
      </p>
      {import.meta.env.DEV && (
        <p className="text-center text-sm">
          <Link to="/dashboard" className="text-muted-foreground underline underline-offset-4">
            Open the dashboard preview (development only)
          </Link>
        </p>
      )}
    </div>
  );
}
