'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, Coffee, ListChecks, Palmtree } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCelebrate } from '@/components/celebration';
import { EmptyState } from '@/components/empty-state';
import { ChangedRow, SessionCard } from '@/components/session-card';
import { RestDay } from '@/components/rest-day';
import { LogExtraButton } from '@/components/extra-workout-sheet';
import { TodayOverview } from '@/components/weekly-chart';
import { useDayMutations, useUpdateLog } from '@/lib/queries';
import { SKIP_REASONS, formatShortDate } from '@/lib/format';
import { cn } from '@/lib/utils';

export function DaySessionsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {[0, 1].map((i) => (
        <div key={i} className="space-y-3 rounded-2xl border p-4">
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ))}
    </div>
  );
}

/** Shown on every day of a break, with a way out of it. */
function BreakBanner({ day }) {
  const { endBreak, removeBreak } = useDayMutations();
  const { id, from, to, reason } = day.break;
  const action = day.isToday ? endBreak : removeBreak;
  return (
    <section className="flex items-center gap-3 rounded-2xl border bg-muted/50 p-4" aria-label="Break">
      <Palmtree className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium">On a break · {SKIP_REASONS[reason]}</p>
        <p className="text-sm text-muted-foreground">
          {formatShortDate(from)} – {formatShortDate(to)}. Your streak is safe.
        </p>
      </div>
      <Button
        variant="outline"
        className="h-10 shrink-0"
        disabled={action.isPending}
        onClick={() =>
          action.mutate(id, {
            onSuccess: () => toast.success(day.isToday ? 'Welcome back!' : 'Break removed'),
            onError: (e) => toast.error(e.message || 'Could not save'),
          })
        }
      >
        {day.isToday ? "I'm back" : 'Remove break'}
      </Button>
    </section>
  );
}

/** A day's sessions (Today screen, and the day sheet in Calendar and History), plus any break and extra workouts. */
export function DaySessions(props) {
  const { day, compact } = props;
  // A rest day has its own full view, with the same kind of cards.
  const showOverview = day.isToday && !compact && day.sessions.length > 0;
  return (
    <div className="space-y-4">
      {day.break && <BreakBanner day={day} />}
      <SessionList {...props} />
      {day.editable && <LogExtraButton date={day.date} />}
      {showOverview && <TodayOverview date={day.date} />}
    </div>
  );
}

function SessionList({ day, queryKey, compact = false }) {
  const updateLog = useUpdateLog(queryKey);
  const celebrate = useCelebrate();
  const [doAnyway, setDoAnyway] = useState([]); // sessions to train during a break
  // A promise rather than mutate callbacks: those are dropped if another tick follows quickly.
  const update = async (session, vars) => {
    const finished = vars.completed && !session.log?.completed;
    try {
      await updateLog.mutateAsync(vars);
    } catch (e) {
      toast.error(e.message || 'Could not save');
      return;
    }
    if (finished) celebrate();
  };

  if (!day.plan && day.sessions.length === 0) {
    return (
      <EmptyState
        icon={ListChecks}
        title="No active plan"
        description="Create your weekly plan once, and each day's workout shows up here automatically."
        action={
          <Button className="h-11 w-full" nativeButton={false} render={<Link href="/plans" />}>
            Create a plan
          </Button>
        }
      />
    );
  }

  if (day.sessions.length === 0) {
    // Today's screen gets the full recovery-day view; other days (History sheet) stay simple.
    if (day.isToday && !compact) return <RestDay date={day.date} />;
    return (
      <EmptyState
        icon={day.isFuture ? CalendarCheck : Coffee}
        title="Rest day"
        description={day.isToday ? 'Nothing planned today. Recover well!' : 'Nothing planned for this day.'}
      />
    );
  }

  const done = day.sessions.filter((s) => s.log?.completed);
  const open = day.sessions.filter((s) => !s.log?.completed);
  const isChanged = (s) => s.change && !doAnyway.includes(s._id); // skipped or moved away
  const changed = open.filter(isChanged);
  const toDo = open.filter((s) => !isChanged(s));
  const allDone = done.length > 0 && toDo.length === 0;

  const card = (s) => (
    <SessionCard
      key={s._id}
      session={s}
      exercises={day.exercises}
      date={day.date}
      today={day.today}
      editable={day.editable}
      pending={updateLog.isPending && updateLog.variables?.sessionId === s._id}
      onUpdate={(vars) => update(s, vars)}
      defaultOpen={day.sessions.length === 1}
    />
  );

  return (
    <div className="space-y-4">
      {allDone && day.isToday && (
        <p className="rounded-xl bg-primary/10 px-4 py-3 text-center text-sm font-medium text-primary">
          All done for today. See you tomorrow!
        </p>
      )}
      {toDo.length > 0 && (
        // An odd one out fills its row.
        <div className={cn('grid grid-cols-1 gap-4', !compact && 'lg:grid-cols-2 lg:[&>*:last-child:nth-child(odd)]:col-span-2')}>
          {toDo.map(card)}
        </div>
      )}
      {changed.length > 0 && (
        <div className="space-y-2">
          {changed.map((s) => (
            <ChangedRow
              key={s._id}
              session={s}
              date={day.date}
              editable={day.editable}
              onDoAnyway={() => setDoAnyway((ids) => [...ids, s._id])}
            />
          ))}
        </div>
      )}
      {done.length > 0 && (
        <section className="space-y-2" aria-label="Done">
          <h2 className="text-sm font-medium text-muted-foreground">Done · {done.length}</h2>
          {done.map(card)}
        </section>
      )}
    </div>
  );
}
