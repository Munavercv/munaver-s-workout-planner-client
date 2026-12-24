'use client';

import { Button } from '@/components/ui/button';
import { Sheet, SheetContent } from '@/components/sheet';
import { addDays, formatLongDate } from '@/lib/format';

/** Pick another day for one session: today up to a week ahead. */
export function MoveSheet({ open, onOpenChange, session, date, today, pending, onMove }) {
  const days = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => addDays(today, n)).filter((d) => d !== date);
  const label = (d) => {
    if (d === today) return 'Today';
    if (d === addDays(today, 1)) return 'Tomorrow';
    return formatLongDate(d);
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={`Move ${session.title || session.type}`}
        description="Only this one time. Your weekly plan stays the same."
        size="sm"
      >
        <div className="grid gap-2">
          {days.map((d) => (
            <Button
              key={d}
              variant="outline"
              className="h-10 md:h-12 justify-start px-4 text-base md:text-sm"
              disabled={pending}
              onClick={() => onMove(d)}
            >
              {label(d)}
            </Button>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
