import { ChevronDown, LogOut } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { firstNameOf, initialsOf } from '@/lib/format';
import type { User } from '@/types/api';

interface UserMenuProps {
  user: Pick<User, 'name' | 'email'>;
  onLogout: () => void;
}

export function UserMenu({ user, onLogout }: UserMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex min-h-11 items-center gap-2.5 rounded-full py-1 pr-2 pl-1 transition-colors hover:bg-muted data-[state=open]:bg-muted"
        aria-label={`Account menu for ${user.name}`}
      >
        <span
          className="flex size-9 items-center justify-center rounded-full bg-accent text-sm font-bold text-primary"
          aria-hidden="true"
        >
          {initialsOf(user.name)}
        </span>
        <span className="hidden text-[15px] font-semibold sm:inline">{firstNameOf(user.name)}</span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        <DropdownMenuLabel>
          <p className="truncate font-semibold">{user.name}</p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onLogout}>
          <LogOut aria-hidden="true" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
