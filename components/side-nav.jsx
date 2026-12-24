'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Dumbbell, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LevelBar } from '@/components/progress-strip';
import { useLogout, useMe } from '@/lib/auth';
import { hasProgress } from '@/lib/game';
import { useStats } from '@/lib/queries';
import { NAV_ITEMS, SECONDARY_NAV_ITEMS, isActive } from '@/components/nav-items';

function NavLink({ href, label, icon: Icon, active }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
        active
          ? 'bg-primary/10 text-primary'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      <Icon className="size-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
      {label}
    </Link>
  );
}

/** Tablet/desktop sidebar (hidden on phones, where the bottom bar is used). */
export function SideNav() {
  const pathname = usePathname();
  const { data: me } = useMe();
  const { data: stats } = useStats();
  const logout = useLogout();
  const secondary = SECONDARY_NAV_ITEMS.filter((i) => !i.adminOnly || me?.role === 'admin');

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r bg-background md:flex">
      <Link href="/today" className="flex h-16 items-center gap-2 px-5 text-base font-semibold">
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Dumbbell className="size-4" aria-hidden />
        </span>
        Planner
      </Link>

      <nav aria-label="Main" className="flex flex-1 flex-col justify-between px-3 pb-4">
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => (
            <li key={item.href}>
              <NavLink {...item} active={isActive(pathname, item.href)} />
            </li>
          ))}
        </ul>
        <div>
          {hasProgress(stats) && <LevelBar stats={stats} className="px-3 pb-5 text-sm" />}
          <ul className="space-y-1 border-t pt-4">
            {secondary.map((item) => (
              <li key={item.href}>
                <NavLink {...item} active={isActive(pathname, item.href)} />
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => logout.mutate()}
                disabled={logout.isPending}
                className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
              >
                <LogOut className="size-5" strokeWidth={1.75} aria-hidden />
                Sign out
              </button>
            </li>
          </ul>
        </div>
      </nav>
    </aside>
  );
}
