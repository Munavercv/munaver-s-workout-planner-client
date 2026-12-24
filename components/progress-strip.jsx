'use client';

import { Check, Flame } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { hasProgress, levelFor, weekGoalReached } from '@/lib/game';
import { useStats } from '@/lib/queries';
import { cn } from '@/lib/utils';

/** A circle filled to `share` (0 to 1) around its children. */
export function Ring({ share, className, children }) {
  return (
    <span className={cn('relative flex size-11 shrink-0 items-center justify-center', className)}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="3.5" aria-hidden>
        <circle cx="18" cy="18" r="16" className="stroke-muted" />
        {share > 0 && (
          <circle
            cx="18"
            cy="18"
            r="16"
            pathLength="100"
            strokeDasharray={`${Math.min(share, 1) * 100} 100`}
            strokeLinecap="round"
            className="stroke-primary transition-[stroke-dasharray] duration-700 motion-reduce:transition-none"
          />
        )}
      </svg>
      {children}
    </span>
  );
}

/** Fills up as this week's sessions get done. Decorative: say the numbers in text beside it. */
export function WeekRing({ stats }) {
  const { planned, completed } = stats.thisWeek;
  return (
    <Ring share={planned ? completed / planned : 0}>
      {weekGoalReached(stats) ? (
        <Check className="size-5 text-primary" strokeWidth={3} aria-hidden />
      ) : (
        <span className="text-xs font-semibold tabular-nums" aria-hidden>
          {planned ? `${completed}/${planned}` : '–'}
        </span>
      )}
    </Ring>
  );
}

/** "Level 4 … 100 XP to go" above a progress bar. */
export function LevelBar({ stats, className }) {
  const { level, xpToNext, progress } = levelFor(stats.totalWorkouts);
  return (
    <div className={className}>
      <p className="mb-2 flex items-baseline justify-between gap-3">
        <span className="font-semibold leading-tight">Level {level}</span>
        <span className="text-xs tabular-nums text-muted-foreground">{xpToNext} XP to go</span>
      </p>
      <Progress
        value={progress}
        aria-label={`Progress to level ${level + 1}`}
        className="**:data-[slot=progress-indicator]:duration-700 **:data-[slot=progress-track]:h-2"
      />
    </div>
  );
}

/** Top of Today and History: streak, this week's goal and level, at a glance. */
export function ProgressStrip() {
  const { data: stats, isPending } = useStats();
  if (isPending) return <Skeleton className="h-28 rounded-2xl" />;
  // Nothing to show before the first plan or workout.
  if (!hasProgress(stats)) return null;

  const { currentStreak: streak, thisWeek } = stats;
  const week = !thisWeek.planned
    ? 'Nothing planned'
    : weekGoalReached(stats)
      ? 'Goal reached'
      : `${thisWeek.completed} of ${thisWeek.planned} done`;

  return (
    <section
      aria-label="Your progress"
      className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-2xl border bg-card p-4 md:grid-cols-[auto_auto_minmax(0,1fr)] md:items-center md:gap-x-10"
    >
      <div className="flex items-center gap-3">
        <span
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-full',
            streak > 0 ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
          )}
        >
          <Flame className={cn('size-6', streak > 0 && 'fill-primary/25')} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-semibold leading-tight tabular-nums">
            {streak} {streak === 1 ? 'day' : 'days'}
          </p>
          <p className="text-xs text-muted-foreground">Streak</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <WeekRing stats={stats} />
        <div className="min-w-0">
          <p className="font-semibold leading-tight">{week}</p>
          <p className="text-xs text-muted-foreground">This week</p>
        </div>
      </div>

      <LevelBar stats={stats} className="col-span-2 md:col-span-1" />
    </section>
  );
}
