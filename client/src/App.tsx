import { Suspense } from 'react';
import { SessionCheck } from '@/features/auth/AuthGate';
import { AppRoutes } from '@/routes/AppRoutes';

export default function App() {
  // Shown while the signed-in shell or the not-found page loads for the first time.
  return (
    <Suspense fallback={<SessionCheck />}>
      <AppRoutes />
    </Suspense>
  );
}
