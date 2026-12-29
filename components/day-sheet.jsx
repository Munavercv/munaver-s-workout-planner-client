'use client';

import { Sheet, SheetContent } from '@/components/sheet';
import { DaySessions, DaySessionsSkeleton } from '@/components/day-sessions';
import { keys, useDay } from '@/lib/queries';
import { formatLongDate } from '@/lib/format';

/** One day's sessions in a sheet, open while `date` is set. Used by Calendar and History. */
export function DaySheet({ date, onOpenChange }) {
  const { data: day, isLoading } = useDay(date);
  return (
    <Sheet open={!!date} onOpenChange={onOpenChange}>
      {date && (
        <SheetContent
          title={formatLongDate(date)}
          description={day?.editable && !day?.isToday ? 'Forgot to tick? You can still log it.' : undefined}
          size="lg"
        >
          {isLoading || !day ? <DaySessionsSkeleton /> : <DaySessions day={day} queryKey={keys.day(date)} compact />}
        </SheetContent>
      )}
    </Sheet>
  );
}
