import { Navigate, Outlet, useLocation } from 'react-router';
import { BrandLogo } from '@/components/common/BrandLogo';
import { ErrorState } from '@/components/common/ErrorState';
import { safeRedirectPath, useCurrentUser } from './useAuth';

/** Full-screen loading: used while the session is checked and while the app shell loads. */
export function SessionCheck() {
  return (
    <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-4">
      <BrandLogo size="lg" iconOnly />
      <p className="text-sm text-muted-foreground">Loading Sweety…</p>
    </div>
  );
}

/** Signed-in area. Nothing private renders until the session check has finished. */
export function ProtectedRoute() {
  const { data: user, isPending, isError, error, refetch, isRefetching } = useCurrentUser();
  const location = useLocation();

  if (isPending) return <SessionCheck />;
  if (user) return <Outlet />;
  if (isError) {
    // The server could not be reached. That is not the same as being signed out.
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <ErrorState
          title="We can't reach Sweety right now"
          message={isRefetching ? 'Trying again…' : error.message}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }
  return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
}

/** Login and register. A signed-in user goes to the page they originally asked for, or the dashboard. */
export function GuestRoute() {
  const { data: user, isPending } = useCurrentUser();
  const location = useLocation();
  const from: unknown = (location.state as { from?: unknown } | null)?.from;

  if (isPending) return <SessionCheck />;
  if (user) return <Navigate to={safeRedirectPath(from)} replace />;
  return <Outlet />;
}
