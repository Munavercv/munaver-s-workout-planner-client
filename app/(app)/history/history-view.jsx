'use client';

import { useMemo, useState } from 'react';
import { CalendarRange, ChevronLeft, ChevronRight, Dumbbell, FileUp, Target, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { BulkImportSheet } from '@/components/bulk-import-sheet';
import { ProgressStrip } from '@/components/progress-strip';
import { TopBar } from '@/components/top-bar';
import { Container } from '@/components/container';
import { Sheet, SheetContent } from '@/components/sheet';
import { DaySessions, DaySessionsSkeleton } from '@/components/day-sessions';
import { keys, useDay, useHistory, useStats } from '@/lib/queries';
import {
  WEEKDAYS_SHORT,
  WEEK_ORDER,
  addDays,
  formatLongDate,
  formatMonth,
  formatShortDate,
  toDateStr,
  weekdayOf,
} from '@/lib/format';
import { levelFor } from '@/lib/game';
import { cn } from '@/lib/utils';

/**
 * Status encoding: shape + fill, never colour alone.
 * done = solid accent, partial = light accent tint, missed = dashed outline,
 * rest = faint neutral fill, skipped = diagonal stripes, pending (today) = accent ring.
 */
const STATUS = {
  done: { label: 'Done', cell: 'bg-primary text-primary-foreground' },
  partial: { label: 'Partly done', cell: 'bg-primary/25 text-foreground' },
  missed: { label: 'Missed', cell: 'border-2 border-dashed border-muted-foreground/45 text-muted-foreground' },
  pending: { label: 'Today, to do', cell: 'ring-2 ring-primary ring-inset text-foreground' },
  rest: { label: 'Rest day', cell: 'bg-muted text-muted-foreground' },
  skipped: { label: 'Skipped', cell: 'bg-muted bg-stripes text-muted-foreground' },
  future: { label: 'Upcoming', cell: 'text-muted-foreground/60' },
  untracked: { label: 'Before tracking', cell: 'text-muted-foreground/50' },
};
const LEGEND = ['done', 'partial', 'missed', 'rest', 'skipped'];

function describe(day) {
  const s = STATUS[day.status];
  const counts = day.planned ? ` (${day.completed}/${day.planned} sessions)` : '';
  return `${formatLongDate(day.date)}: ${s.label}${counts}`;
}

function StatTile({ icon: Icon, label, value, unit, hint }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden />
        {label}
      </div>
      <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight">
        {value}
        {unit && <span className="ml-1 text-base font-normal text-muted-foreground">{unit}</span>}
      </p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Stats() {
  const { data: s, isLoading } = useStats();
  if (isLoading || !s) {
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
    );
  }
  const pct = (v) => (v == null ? '–' : v);
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <StatTile icon={Trophy} label="Best streak" value={s.longestStreak} unit={s.longestStreak === 1 ? 'day' : 'days'} hint={s.longestStreak > 0 && s.currentStreak === s.longestStreak ? "You're on it right now" : "Rest and skipped days don't break it"} />
      <StatTile icon={Dumbbell} label="Workouts" value={s.totalWorkouts} hint={`${levelFor(s.totalWorkouts).xp} XP earned`} />
      <StatTile icon={Target} label="Last 4 weeks" value={pct(s.completion4w)} unit={s.completion4w == null ? '' : '%'} hint="of planned sessions" />
      <StatTile icon={CalendarRange} label="Last 12 weeks" value={pct(s.completion12w)} unit={s.completion12w == null ? '' : '%'} hint="of planned sessions" />
    </div>
  );
}

function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground" aria-label="Legend">
      {LEGEND.map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <span className={cn('size-3.5 rounded-[4px]', STATUS[k].cell)} aria-hidden />
          {STATUS[k].label}
        </li>
      ))}
    </ul>
  );
}

function MonthCalendar({ onPick }) {
  const now = new Date();
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const daysInMonth = new Date(Date.UTC(cursor.y, cursor.m + 1, 0)).getUTCDate();
  const from = toDateStr(cursor.y, cursor.m, 1);
  const to = toDateStr(cursor.y, cursor.m, daysInMonth);
  const { data: days, isLoading } = useHistory(from, to);

  const lead = (weekdayOf(from) + 6) % 7; // Monday-first offset
  const shift = (delta) =>
    setCursor(({ y, m }) => {
      const d = new Date(Date.UTC(y, m + delta, 1));
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
    });
  const isCurrentMonth = cursor.y === now.getFullYear() && cursor.m === now.getMonth();

  return (
    <section className="rounded-2xl border bg-card p-4" aria-label="Monthly calendar">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">{formatMonth(cursor.y, cursor.m)}</h2>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" className="size-10" onClick={() => shift(-1)} aria-label="Previous month">
            <ChevronLeft className="size-5" />
          </Button>
          <Button variant="ghost" size="icon" className="size-10" onClick={() => shift(1)} disabled={isCurrentMonth} aria-label="Next month">
            <ChevronRight className="size-5" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center" role="grid">
        {WEEK_ORDER.map((wd) => (
          <div key={wd} className="pb-1 text-xs font-medium text-muted-foreground" role="columnheader">
            {WEEKDAYS_SHORT[wd].slice(0, 2)}
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <div key={`lead-${i}`} />
        ))}
        {isLoading && !days
          ? Array.from({ length: daysInMonth }, (_, i) => <Skeleton key={i} className="aspect-square rounded-lg" />)
          : (days || []).map((day) => {
              const n = Number(day.date.slice(8));
              const clickable = day.status !== 'future';
              return (
                <button
                  key={day.date}
                  type="button"
                  role="gridcell"
                  disabled={!clickable}
                  onClick={() => onPick(day.date)}
                  title={describe(day)}
                  aria-label={describe(day)}
                  className={cn(
                    'flex aspect-square items-center justify-center rounded-lg text-sm font-medium tabular-nums transition-transform enabled:hover:scale-105 md:text-base',
                    STATUS[day.status].cell,
                  )}
                >
                  {n}
                </button>
              );
            })}
      </div>
      <div className="mt-4">
        <Legend />
      </div>
    </section>
  );
}

/** Last 12 weeks, GitHub-style: one column per week (Mon→Sun), one cell per day. */
function Heatmap({ onPick }) {
  const today = useMemo(() => {
    const d = new Date();
    return toDateStr(d.getFullYear(), d.getMonth(), d.getDate());
  }, []);
  const endSunday = addDays(today, (7 - weekdayOf(today)) % 7);
  const from = addDays(endSunday, -83);
  const { data: days } = useHistory(from, endSunday);

  const weeks = [];
  for (let i = 0; i < (days?.length || 0); i += 7) weeks.push(days.slice(i, i + 7));

  return (
    <section className="rounded-2xl border bg-card p-4" aria-label="Last 12 weeks">
      <h2 className="mb-3 font-semibold">Last 12 weeks</h2>
      {!days ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <div className="flex gap-2">
          <div className="grid grid-rows-7 gap-1 text-[10px] leading-none text-muted-foreground" aria-hidden>
            {WEEK_ORDER.map((wd, i) => (
              <span key={wd} className="flex items-center">
                {i % 2 === 0 ? WEEKDAYS_SHORT[wd].slice(0, 1) : ''}
              </span>
            ))}
          </div>
          <div className="grid flex-1 grid-flow-col grid-cols-12 grid-rows-7 gap-1">
            {weeks.flat().map((day) => (
              <button
                key={day.date}
                type="button"
                disabled={day.status === 'future'}
                onClick={() => onPick(day.date)}
                title={describe(day)}
                aria-label={describe(day)}
                className={cn(
                  'aspect-square min-h-2.5 rounded-[3px] enabled:hover:ring-2 enabled:hover:ring-foreground/40',
                  day.status === 'missed' ? 'border border-dashed border-muted-foreground/45' : STATUS[day.status].cell,
                  (day.status === 'future' || day.status === 'untracked') && 'bg-muted/40',
                  day.status === 'pending' && 'ring-1',
                )}
              />
            ))}
          </div>
        </div>
      )}
      {days?.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          {formatShortDate(from)} – {formatShortDate(endSunday)}
        </p>
      )}
    </section>
  );
}

function DaySheet({ date, onOpenChange }) {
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

export function HistoryView() {
  const [picked, setPicked] = useState(null);
  const [importing, setImporting] = useState(false);
  return (
    <>
      <TopBar title="History" subtitle="Your consistency" size="wide" />
      <Container as="main" size="wide" className="space-y-4 pt-2 pb-8">
        <ProgressStrip />
        <Stats />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <MonthCalendar onPick={setPicked} />
          <Heatmap onPick={setPicked} />
        </div>
        <Button variant="outline" className="h-12 w-full text-base" onClick={() => setImporting(true)}>
          <FileUp className="size-5" aria-hidden /> Import past activities
        </Button>
      </Container>
      {importing && <BulkImportSheet onClose={() => setImporting(false)} />}
      <DaySheet date={picked} onOpenChange={(o) => !o && setPicked(null)} />
    </>
  );
}
