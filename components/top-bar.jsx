import Link from 'next/link';
import { UserRound } from 'lucide-react';
import { Container } from '@/components/container';

/**
 * Page header: title (+ optional actions) on the left/right.
 * On phones it also shows the account link; on desktop that lives in the sidebar.
 */
export function TopBar({ title, subtitle, actions, size }) {
  return (
    <header
      className="sticky top-0 z-30 bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <Container size={size} className="flex h-14 items-center justify-between gap-3 md:h-20">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold leading-tight md:text-2xl">{title}</h1>
          {subtitle && (
            <p className="truncate text-xs text-muted-foreground md:text-sm">{subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {actions}
          <Link
            href="/settings"
            aria-label="Account and settings"
            className="flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
          >
            <UserRound className="size-5" aria-hidden />
          </Link>
        </div>
      </Container>
    </header>
  );
}
