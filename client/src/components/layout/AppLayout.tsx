import { Outlet } from 'react-router';
import { MobileNavigation } from '@/components/layout/MobileNavigation';
import { Navbar } from '@/components/layout/Navbar';
import { notifyPreviewAction, previewUser } from '@/dev/previewData';

// Part 6 replaces this with the signed-in user from the auth API. Until then the
// fictional preview user is shown in development only.
const user = import.meta.env.DEV ? previewUser : null;
const handleLogout = () => (import.meta.env.DEV ? notifyPreviewAction('Log out') : undefined);

export function AppLayout() {
  return (
    <div className="min-h-dvh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <Navbar user={user} onLogout={handleLogout} />
      <main
        id="main-content"
        className="mx-auto max-w-[1240px] px-4 pt-6 pb-28 md:px-6 md:pt-10 md:pb-16 lg:px-10"
      >
        <Outlet />
      </main>
      <MobileNavigation />
    </div>
  );
}
