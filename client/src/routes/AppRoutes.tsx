import { lazy } from 'react';
import { Route, Routes } from 'react-router';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { GuestRoute, ProtectedRoute } from '@/features/auth/AuthGate';
import { useAccountChangeGuard, useSessionExpiryHandler } from '@/features/auth/useAuth';

// Each page is downloaded the first time it is visited, so the sign-in page does
// not pull in the charting and reporting code. The layouts show a loading state
// (see their <Suspense>) while a page loads.
// The signed-in shell (navigation, account menu) is not needed on the sign-in page either.
const AppLayout = lazy(() =>
  import('@/components/layout/AppLayout').then((m) => ({ default: m.AppLayout })),
);
const LoginPage = lazy(() => import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import('@/pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const OverviewPage = lazy(() =>
  import('@/pages/OverviewPage').then((m) => ({ default: m.OverviewPage })),
);
const HistoryPage = lazy(() =>
  import('@/pages/HistoryPage').then((m) => ({ default: m.HistoryPage })),
);
const ReportsPage = lazy(() =>
  import('@/pages/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
const NotFoundPage = lazy(() =>
  import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

export function AppRoutes() {
  useSessionExpiryHandler();
  useAccountChangeGuard();

  return (
    <Routes>
      {/* Signed-in area: signed-out visitors are sent to /login. */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="dashboard" element={<OverviewPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="reports" element={<ReportsPage />} />
        </Route>
      </Route>

      {/* Guest-only: signed-in visitors are sent to the dashboard. */}
      <Route element={<GuestRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
