import { Link, useLocation } from 'react-router';
import { NAV_ITEMS } from '@/components/layout/navItems';
import { cn } from '@/lib/utils';

/** Bottom tab bar for phones. Hidden from md (768px) upwards, where the top navigation shows. */
export function MobileNavigation() {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-3">
        {NAV_ITEMS.map(({ to, shortLabel, icon: Icon, isActive }) => {
          const active = isActive(pathname);
          return (
            <li key={to}>
              <Link
                to={to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-16 flex-col items-center justify-center gap-1 text-[13px] font-semibold',
                  active
                    ? 'text-primary before:absolute before:inset-x-8 before:top-0 before:h-0.5 before:rounded-full before:bg-primary'
                    : 'text-muted-foreground',
                )}
              >
                <Icon
                  className="size-[22px]"
                  strokeWidth={active ? 2.25 : 1.75}
                  aria-hidden="true"
                />
                {shortLabel}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
