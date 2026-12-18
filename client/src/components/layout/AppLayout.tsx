import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { LoadingState } from '@/components/common/LoadingState';
import { MobileNavigation } from '@/components/layout/MobileNavigation';
import { Navbar } from '@/components/layout/Navbar';
import { useCurrentUser, useLogout } from '@/features/auth/useAuth';

/** Signed-in shell. Only rendered inside ProtectedRoute, so the user is always present. */
export function AppLayout() {
  const { data: user } = useCurrentUser();
  const logout = useLogout();
  if (!user) return null;

  return (
    <div className="min-h-dvh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <Navbar
        user={user}
        loggingOut={logout.isPending}
        onLogout={() => {
          if (!logout.isPending) logout.mutate();
        }}
      />
      <main
        id="main-content"
        className="mx-auto max-w-[1240px] px-4 pt-6 pb-28 md:px-6 md:pt-10 md:pb-16 lg:px-10"
      >
        <Suspense fallback={<LoadingState label="Loading page" rows={4} />}>
          <Outlet />
        </Suspense>
      </main>
      <MobileNavigation />
    </div>
  );
}
