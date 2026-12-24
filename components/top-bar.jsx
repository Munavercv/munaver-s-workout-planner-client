'use client';

import Link from 'next/link';
import { UserRound } from 'lucide-react';
import { Container } from '@/components/container';
import { Ring } from '@/components/progress-strip';
import { hasProgress, levelFor } from '@/lib/game';
import { useStats } from '@/lib/queries';

/** Account icon; once there's progress, ringed by the way to the next level. */
function AccountLink() {
  const { data: stats } = useStats();
  const level = hasProgress(stats) ? levelFor(stats.totalWorkouts) : null;
  return (
    <Link
      href="/settings"
      aria-label={level ? `Account and settings, level ${level.level}` : 'Account and settings'}
      className="flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
    >
      {level ? (
        <Ring share={level.progress / 100} className="size-10">
          <UserRound className="size-5" aria-hidden />
          <span className="absolute -right-0.5 -bottom-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground ring-2 ring-background">
            {level.level}
          </span>
        </Ring>
      ) : (
        <UserRound className="size-5" aria-hidden />
      )}
    </Link>
  );
}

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
          <AccountLink />
        </div>
      </Container>
    </header>
  );
}
