'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent } from '@/components/sheet';
import { FormField, fieldClass } from '@/components/form-field';
import { SKIP_REASONS, addDays, formatShortDate } from '@/lib/format';
import { cn } from '@/lib/utils';

const MAX_BREAK_DAYS = 90;

function Choice({ label, value, options, onChange, className }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('grid gap-2', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'min-h-10 md:min-h-12 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
            value === o.value ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Skip one session, or everything from this day until a chosen date. */
export function SkipSheet({ open, onOpenChange, session, date, pending, onSkip, onBreak }) {
  const [reason, setReason] = useState('sick');
  const [scope, setScope] = useState('one');
  const [to, setTo] = useState(() => addDays(date, 6));
  const max = addDays(date, MAX_BREAK_DAYS - 1);
  const validTo = to >= date && to <= max;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={`Skip ${session.title || session.type}?`}
        description="Skipping doesn't break your streak or lower your completion %."
        size="sm"
        footer={
          <Button
            className="h-11 md:h-12 w-full text-base"
            disabled={pending || (scope === 'range' && !validTo)}
            onClick={() => (scope === 'one' ? onSkip(reason) : onBreak({ from: date, to, reason }))}
          >
            {scope === 'one' ? 'Skip session' : 'Start break'}
          </Button>
        }
      >
        <div className="space-y-5">
          <Choice
            label="Reason"
            className="grid-cols-3"
            value={reason}
            onChange={setReason}
            options={Object.entries(SKIP_REASONS).map(([value, label]) => ({ value, label }))}
          />
          <Choice
            label="What to skip"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'one', label: 'Just this session' },
              { value: 'range', label: `Everything from ${formatShortDate(date)} until…` },
            ]}
          />
          {scope === 'range' && (
            <FormField id="break-to" label="Last day of the break" hint={`Up to ${MAX_BREAK_DAYS} days. You can end it early.`}>
              <Input
                id="break-to"
                type="date"
                min={date}
                max={max}
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className={fieldClass}
              />
            </FormField>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
