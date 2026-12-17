import { Link, useLocation } from 'react-router';
import { BrandLogo } from '@/components/common/BrandLogo';
import { NAV_ITEMS } from '@/components/layout/navItems';
import { UserMenu } from '@/components/layout/UserMenu';
import { cn } from '@/lib/utils';
import type { User } from '@/types/api';

interface NavbarProps {
  user: Pick<User, 'name' | 'email'>;
  onLogout: () => void;
  loggingOut: boolean;
}

export function Navbar({ user, onLogout, loggingOut }: NavbarProps) {
  const { pathname } = useLocation();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-6 px-4 md:h-[72px] md:px-6 lg:px-10">
        <Link to="/dashboard" className="rounded-lg" aria-label="Sweety home">
          <BrandLogo size="md" />
        </Link>

        <nav aria-label="Main" className="hidden h-full md:block">
          <ul className="flex h-full items-center gap-2 lg:gap-6">
            {NAV_ITEMS.map((item) => {
              const active = item.isActive(pathname);
              return (
                <li key={item.to} className="h-full">
                  <Link
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'relative flex h-full items-center px-3 text-[15px] font-semibold transition-colors',
                      active
                        ? 'text-primary after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex min-w-0 justify-end">
          <UserMenu user={user} onLogout={onLogout} loggingOut={loggingOut} />
        </div>
      </div>
    </header>
  );
}
