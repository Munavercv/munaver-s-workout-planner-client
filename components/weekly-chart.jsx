'use client';

import { useState } from 'react';
import { Flame } from 'lucide-react';
import { NextUp, Week } from '@/components/rest-day';
import { Skeleton } from '@/components/ui/skeleton';
import { useHistory, useStats } from '@/lib/queries';
import { addDays, formatShortDate, weekdayOf } from '@/lib/format';
import { cn } from '@/lib/utils';

const WEEKS = 8;

/** Day summaries -> one entry per week (Monday first), oldest first. */
function toWeeks(days, monday) {
  return Array.from({ length: WEEKS }, (_, i) => {
    const from = addDays(monday, (i - WEEKS + 1) * 7);
    const to = addDays(from, 6);
    // Days before tracking started weren't really planned.
    const tracked = days.filter((d) => d.date >= from && d.date <= to && d.status !== 'untracked');
    const sum = (key) => tracked.reduce((n, d) => n + d[key], 0);
    return { from, to, current: from === monday, tracked: tracked.length > 0, done: sum('completed'), planned: sum('planned') };
  });
}

/** "3 of 5 sessions done" */
function describe({ tracked, done, planned }) {
  if (!tracked) return 'Not tracked yet';
  if (!planned) return 'Nothing planned';
  return `${done} of ${planned} ${planned === 1 ? 'session' : 'sessions'} done`;
}

/**
 * Sessions completed per week. Hover, focus or tap a bar to read that week below the
 * chart. Until two weeks have workouts there's nothing to compare, so this week's days show.
 */
function WeeklyChart({ date }) {
  const monday = addDays(date, -((weekdayOf(date) + 6) % 7));
  const { data: days, isError } = useHistory(addDays(monday, -7 * (WEEKS - 1)), addDays(monday, 6));
  const { data: stats } = useStats();
  const [picked, setPicked] = useState(WEEKS - 1);

  if (!days) return isError ? null : <Skeleton className="h-56 rounded-2xl" />;

  const weeks = toWeeks(days, monday);
  if (weeks.filter((w) => w.done > 0).length < 2) return <Week date={date} />;

  const max = Math.max(...weeks.map((w) => w.done));
  const active = weeks[picked];
  const range = (w) => (w.current ? 'This week' : `${formatShortDate(w.from)} – ${formatShortDate(w.to)}`);
  const reset = () => setPicked(WEEKS - 1);

  return (
    <section className="rounded-2xl border bg-card p-4" aria-label="Sessions done per week">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Sessions per week</h2>
        {stats?.currentStreak > 0 && (
          <p className="flex items-center gap-1 text-sm font-medium">
            <Flame className="size-4 text-primary" aria-hidden /> {stats.currentStreak}-day streak
          </p>
        )}
      </div>

      <ol className="mt-3 grid grid-cols-8 border-b" onMouseLeave={reset}>
        {weeks.map((w, i) => (
          <li key={w.from}>
            <button
              type="button"
              aria-label={`${range(w)}: ${describe(w)}`}
              aria-pressed={i === picked}
              onMouseEnter={() => setPicked(i)}
              onFocus={() => setPicked(i)}
              onClick={() => setPicked(i)}
              className="flex h-32 w-full flex-col items-center justify-end rounded-t-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {i === picked && <span className="mb-1 text-sm font-semibold tabular-nums">{w.done}</span>}
              <span
                className={cn('w-6 max-w-[70%] rounded-t-[4px]', i === picked ? 'bg-primary' : 'bg-primary/70')}
                style={{ height: `${(w.done / max) * 6.25}rem` }}
              />
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground" aria-hidden>
        <span>{formatShortDate(weeks[0].from)}</span>
        <span>This week</span>
      </div>

      <p className="mt-3 text-sm">
        <span className="font-medium">{range(active)}</span>
        <span className="text-muted-foreground"> · {describe(active)}</span>
      </p>
    </section>
  );
}

/** Below today's sessions: how training is going, and what comes next. */
export function TodayOverview({ date }) {
  return (
    <div className="grid gap-4 lg:auto-cols-fr lg:grid-flow-col">
      <WeeklyChart date={date} />
      <NextUp date={date} />
    </div>
  );
}
