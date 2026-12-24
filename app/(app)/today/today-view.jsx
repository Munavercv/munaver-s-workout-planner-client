'use client';

import { CelebrationProvider } from '@/components/celebration';
import { ProgressStrip } from '@/components/progress-strip';
import { TopBar } from '@/components/top-bar';
import { Container } from '@/components/container';
import { DaySessions, DaySessionsSkeleton } from '@/components/day-sessions';
import { useToday, keys } from '@/lib/queries';
import { formatLongDate } from '@/lib/format';

export function TodayView() {
  const { data: day, isLoading, error } = useToday();

  return (
    <CelebrationProvider>
      <TopBar
        title="Today"
        subtitle={day ? `${formatLongDate(day.date)}${day.plan ? ` · ${day.plan.name}` : ''}` : ' '}
        size="wide"
      />
      <Container as="main" size="wide" className="pt-2 pb-8">
        {isLoading ? (
          <DaySessionsSkeleton />
        ) : error ? (
          <p className="py-10 text-center text-sm text-destructive">{error.message}</p>
        ) : (
          <div className="space-y-4">
            <ProgressStrip />
            <DaySessions day={day} queryKey={keys.today} />
          </div>
        )}
      </Container>
    </CelebrationProvider>
  );
}
