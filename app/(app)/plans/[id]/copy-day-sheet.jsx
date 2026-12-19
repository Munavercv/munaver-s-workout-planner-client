'use client';

import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent } from '@/components/sheet';
import { WEEKDAYS, WEEK_ORDER } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Pick target weekdays to copy the current day's sessions to (replaces their sessions). */
export function CopyDaySheet({ open, onOpenChange, fromWeekday, days, onCopy }) {
  const [targets, setTargets] = useState(new Set());
  useEffect(() => {
    if (open) setTargets(new Set());
  }, [open]);

  const toggle = (wd) =>
    setTargets((prev) => {
      const next = new Set(prev);
      next.has(wd) ? next.delete(wd) : next.add(wd);
      return next;
    });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={`Copy ${WEEKDAYS[fromWeekday]} to…`}
        description="Sessions on the selected days will be replaced."
        size="sm"
        footer={
          <Button className="h-11 w-full" disabled={!targets.size} onClick={() => onCopy([...targets])}>
            Copy to {targets.size || ''} day{targets.size === 1 ? '' : 's'}
          </Button>
        }
      >
        <ul className="space-y-1">
          {WEEK_ORDER.filter((wd) => wd !== fromWeekday).map((wd) => {
            const selected = targets.has(wd);
            const count = days[wd]?.sessions.length || 0;
            return (
              <li key={wd}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={selected}
                  onClick={() => toggle(wd)}
                  className="flex h-12 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-muted"
                >
                  <span
                    className={cn(
                      'flex size-6 items-center justify-center rounded-md border-2',
                      selected ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
                    )}
                    aria-hidden
                  >
                    {selected && <Check className="size-4" strokeWidth={3} />}
                  </span>
                  <span className="flex-1 font-medium">{WEEKDAYS[wd]}</span>
                  <span className="text-sm text-muted-foreground">
                    {count ? `${count} session${count > 1 ? 's' : ''}` : 'Rest'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
