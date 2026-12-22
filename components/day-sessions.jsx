'use client';

import Link from 'next/link';
import { CalendarCheck, Coffee, ListChecks } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/empty-state';
import { SessionCard } from '@/components/session-card';
import { RestDay } from '@/components/rest-day';
import { useUpdateLog } from '@/lib/queries';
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

/** Renders a day's sessions (Today screen and History day sheet). */
export function DaySessions({ day, queryKey, compact = false }) {
  const updateLog = useUpdateLog(queryKey);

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

  const allDone = day.sessions.every((s) => s.log?.completed);

  return (
    <div className="space-y-4">
      {allDone && day.isToday && (
        <p className="rounded-xl bg-primary/10 px-4 py-3 text-center text-sm font-medium text-primary">
          All done for today. See you tomorrow!
        </p>
      )}
      <div className={cn('grid grid-cols-1 gap-4', !compact && day.sessions.length > 1 && 'lg:grid-cols-2')}>
        {day.sessions.map((s) => (
          <SessionCard
            key={s._id}
            session={s}
            exercises={day.exercises}
            date={day.date}
            editable={day.editable}
            pending={updateLog.isPending && updateLog.variables?.sessionId === s._id}
            onUpdate={(vars) =>
              updateLog.mutate(vars, { onError: (e) => toast.error(e.message || 'Could not save') })
            }
          />
        ))}
      </div>
    </div>
  );
}
