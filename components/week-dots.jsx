'use client';

import { useHistory } from '@/lib/queries';
import { WEEKDAYS, WEEKDAYS_SHORT, addDays, weekdayOf } from '@/lib/format';
import { cn } from '@/lib/utils';

const STATUS_DOT = {
  done: 'bg-primary text-primary-foreground',
  partial: 'bg-primary/25',
  missed: 'border-2 border-dashed border-muted-foreground/45',
  pending: 'ring-2 ring-primary ring-inset',
  rest: 'bg-muted',
  skipped: 'bg-muted bg-stripes',
  future: 'border border-border',
  untracked: 'border border-border',
};
const STATUS_LABEL = {
  done: 'done',
  partial: 'partly done',
  missed: 'missed',
  pending: 'to do',
  rest: 'rest',
  skipped: 'skipped',
  future: 'upcoming',
  untracked: 'not tracked',
};

/** Monday to Sunday of the week containing `date` (today), one dot per day. */
export function WeekDots({ date }) {
  const monday = addDays(date, -((weekdayOf(date) + 6) % 7));
  const { data: days } = useHistory(monday, addDays(monday, 6));
  return (
    <ol className="grid grid-cols-7 gap-1.5 text-center">
      {(days || Array.from({ length: 7 }, (_, i) => ({ date: addDays(monday, i), status: 'future' }))).map((d) => {
        const isToday = d.date === date;
        const label = `${WEEKDAYS[weekdayOf(d.date)]}: ${STATUS_LABEL[d.status]}`;
        return (
          <li key={d.date} className="flex flex-col items-center gap-1.5">
            <span className={cn('text-[11px] font-medium', isToday ? 'text-primary' : 'text-muted-foreground')}>
              {WEEKDAYS_SHORT[weekdayOf(d.date)].slice(0, 2)}
            </span>
            <span
              className={cn(
                'size-7 rounded-full',
                STATUS_DOT[d.status],
                isToday && 'ring-2 ring-primary ring-offset-2 ring-offset-card',
              )}
              title={label}
              role="img"
              aria-label={`${label}${isToday ? ' (today)' : ''}`}
            />
          </li>
        );
      })}
    </ol>
  );
}
