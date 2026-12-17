import { cn } from '@/lib/utils';

const SIZES = {
  sm: { icon: 'h-7 w-7', text: 'text-[24px]' },
  md: { icon: 'h-7 w-7 md:h-8 md:w-8', text: 'text-[26px] md:text-[30px]' },
  lg: { icon: 'h-11 w-11', text: 'text-[34px]' },
} as const;

interface BrandLogoProps {
  size?: keyof typeof SIZES;
  /** Icon only, for tight spaces. It keeps an accessible "Sweety" name. */
  iconOnly?: boolean;
  className?: string;
}

/** Burgundy droplet with a small glucose wave, plus the Sweety wordmark. */
export function BrandLogo({ size = 'md', iconOnly = false, className }: BrandLogoProps) {
  const sizes = SIZES[size];
  return (
    <span
      className={cn('inline-flex items-center gap-2.5', className)}
      {...(iconOnly ? { role: 'img', 'aria-label': 'Sweety' } : {})}
    >
      <svg viewBox="0 0 32 32" className={cn(sizes.icon, 'shrink-0')} aria-hidden="true">
        <path
          className="fill-primary"
          d="M16 1.5C16 1.5 4.5 14.6 4.5 21.5a11.5 11.5 0 0 0 23 0C27.5 14.6 16 1.5 16 1.5Z"
        />
        <path
          fill="none"
          stroke="white"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M9.5 22.5c1.6 0 2.1-3.5 3.7-3.5s2.1 5 3.7 5 2.1-3.5 3.7-3.5 1.4 1 2 1"
        />
      </svg>
      {!iconOnly && (
        <span className={cn('font-display leading-none font-semibold text-primary', sizes.text)}>
          Sweety
        </span>
      )}
    </span>
  );
}
