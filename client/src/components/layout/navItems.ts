import { ChartColumn, History, House, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  isActive: (pathname: string) => boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    to: '/dashboard',
    label: 'Overview',
    shortLabel: 'Overview',
    icon: House,
    // "/" also shows the overview during development.
    isActive: (pathname) => pathname === '/' || pathname.startsWith('/dashboard'),
  },
  {
    to: '/history',
    label: 'Reading history',
    shortLabel: 'History',
    icon: History,
    isActive: (pathname) => pathname.startsWith('/history'),
  },
  {
    to: '/reports',
    label: 'Reports',
    shortLabel: 'Reports',
    icon: ChartColumn,
    isActive: (pathname) => pathname.startsWith('/reports'),
  },
];
