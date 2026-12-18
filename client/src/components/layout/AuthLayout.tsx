import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { LoadingState } from '@/components/common/LoadingState';
import { BrandLogo } from '@/components/common/BrandLogo';

export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        <BrandLogo size="lg" />
        <p className="text-[15px] text-muted-foreground">Your glucose, simply tracked.</p>
      </div>
      <main className="w-full max-w-[440px] rounded-2xl border border-border bg-card p-6 sm:p-8">
        <Suspense fallback={<LoadingState label="Loading" rows={3} />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
