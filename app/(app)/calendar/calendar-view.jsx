'use client';

import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, CloudOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Container } from '@/components/container';
import { DaySheet } from '@/components/day-sheet';
import { EmptyState } from '@/components/empty-state';
import { NativeSelect } from '@/components/native-select';
import { TopBar } from '@/components/top-bar';
import { TrendChart } from '@/components/trend-chart';
import {
  UNITS,
  bucketsOf,
  bySport,
  comparisonOf,
  filterWorkouts,
  periodLabel,
  periodOf,
  stepPeriod,
  totalsOf,
  usesMiles,
  within,
} from '@/lib/analytics';
import {
  WEEKDAYS_SHORT,
  WEEK_ORDER,
  addDays,
  formatDuration,
  formatLongDate,
  formatMonth,
  toDateStr,
  weekdayOf,
} from '@/lib/format';
import { useAnalytics } from '@/lib/queries';
import { sessionTypeIcon } from '@/lib/session-types';
import { cn } from '@/lib/utils';

const UNIT_LABELS = { week: 'Week', month: 'Month', year: 'Year' };
const MEASURE_LABELS = {
  workouts: 'Workouts',
  movingSec: 'Time',
  distanceM: 'Distance',
  elevationM: 'Elevation',
  calories: 'Calories',
};
const CHART_MEASURES = ['workouts', 'movingSec', 'distanceM', 'calories'];

const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
const monthName = (date) => formatMonth(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1);
const shortMonth = (date) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' });

function formatMeasure(key, value, miles) {
  if (key === 'workouts') return plural(value, 'workout');
  if (key === 'movingSec') return formatDuration(value) || '0 min';
  if (key === 'distanceM') {
    const distance = value / (miles ? 1609.344 : 1000);
    return `${distance.toLocaleString(undefined, { maximumFractionDigits: distance < 100 ? 1 : 0 })} ${miles ? 'mi' : 'km'}`;
  }
  return `${Math.round(value).toLocaleString()} ${key === 'calories' ? 'kcal' : 'm'}`;
}

function Filters({ unit, setUnit, date, setDate, today, types, type, setType, kind, setKind }) {
  const period = periodOf(unit, date);
  const current = today >= period.from && today <= period.to;
  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
      <div className="grid grid-cols-3 rounded-lg bg-muted p-1 lg:w-56" role="group" aria-label="Period">
        {UNITS.map((u) => (
          <button
            key={u}
            type="button"
            aria-pressed={u === unit}
            onClick={() => setUnit(u)}
            className={cn(
              'h-9 rounded-md text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring',
              u === unit && 'bg-background text-foreground shadow-sm dark:bg-input',
            )}
          >
            {UNIT_LABELS[u]}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1 lg:flex-1">
        <Button variant="ghost" size="icon" className="size-10" onClick={() => setDate(stepPeriod(unit, date, -1))} aria-label={`Previous ${unit}`}>
          <ChevronLeft className="size-5" />
        </Button>
        <p className="min-w-0 flex-1 truncate text-center font-semibold lg:max-w-52" aria-live="polite">
          {periodLabel(unit, period)}
        </p>
        <Button variant="ghost" size="icon" className="size-10" disabled={period.to >= today} onClick={() => setDate(stepPeriod(unit, date, 1))} aria-label={`Next ${unit}`}>
          <ChevronRight className="size-5" />
        </Button>
        <Button variant="outline" className="h-10 px-3" disabled={current} onClick={() => setDate(today)}>
          Today
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:w-80">
        <NativeSelect aria-label="Sport" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All sports</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Workouts" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">All workouts</option>
          <option value="planned">Planned</option>
          <option value="extra">Extra</option>
        </NativeSelect>
      </div>
    </div>
  );
}

/** "+12%", or "+3" for small counts. Neutral: more isn't always better. */
function change(now, before, count) {
  if (now === before) return 'Same';
  const sign = now > before ? '+' : '−';
  const diff = Math.abs(now - before);
  if (count) return `${sign}${diff.toLocaleString()}`;
  return before ? `${sign}${Math.round((diff / before) * 100).toLocaleString()}%` : 'None before';
}

function Totals({ totals, before, beforeLabel, miles }) {
  const tiles = [
    { label: 'Workouts', value: totals.workouts.toLocaleString(), change: change(totals.workouts, before.workouts, true) },
    { label: 'Active days', value: totals.days, change: change(totals.days, before.days, true) },
    ...['movingSec', 'distanceM', 'elevationM', 'calories']
      .filter((key) => totals[key] > 0)
      .map((key) => ({
        label: MEASURE_LABELS[key],
        value: formatMeasure(key, totals[key], miles),
        change: change(totals[key], before[key]),
        // A total that covers only some workouts says so.
        hint: totals.known[key] < totals.workouts && `From ${totals.known[key]} of ${plural(totals.workouts, 'workout')}`,
      })),
  ];
  return (
    <section aria-label="Totals">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-2xl border bg-card p-4">
            <dt className="text-sm text-muted-foreground">{t.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tracking-tight">{t.value}</dd>
            {before.workouts > 0 && <dd className="mt-0.5 text-xs text-muted-foreground">{t.change}</dd>}
            {t.hint && <dd className="mt-0.5 text-xs text-muted-foreground">{t.hint}</dd>}
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">
        {before.workouts > 0 ? `Compared with ${beforeLabel}` : `No workouts in ${beforeLabel} to compare with`}
      </p>
    </section>
  );
}

/** Week or month: the sports done each day. Tap a day for its sessions. */
function DayGrid({ unit, period, workouts, today, onPick }) {
  const days = bucketsOf(workouts, unit, period);
  const lead = (weekdayOf(period.from) + 6) % 7; // Monday first
  return (
    <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
      {WEEK_ORDER.map((wd) => (
        <div key={wd} className="pb-1 text-center text-xs font-medium text-muted-foreground" aria-hidden>
          {WEEKDAYS_SHORT[wd].slice(0, 2)}
        </div>
      ))}
      {days.map(({ from: date }, i) => {
        const sports = bySport(within(workouts, { from: date, to: date }));
        const icons = sports.length > 2 ? sports.slice(0, 1) : sports;
        const done = sports.map((s) => (s.workouts > 1 ? `${s.type} ×${s.workouts}` : s.type)).join(', ');
        const description = `${formatLongDate(date)}: ${done || 'no workouts'}`;
        return (
          <button
            key={date}
            type="button"
            disabled={date > today}
            onClick={() => onPick(date)}
            aria-label={description}
            title={description}
            style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
            className={cn(
              'flex min-w-0 flex-col items-center gap-1 rounded-lg py-1.5 text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:text-muted-foreground/50',
              unit === 'week' ? 'min-h-20' : 'min-h-14 md:min-h-16',
              sports.length ? 'bg-primary/15 font-medium enabled:hover:bg-primary/25' : 'enabled:hover:bg-muted',
              date === today && 'ring-2 ring-primary ring-inset',
            )}
          >
            {Number(date.slice(8))}
            {sports.length > 0 && (
              <span className="flex flex-wrap items-center justify-center gap-0.5 text-primary">
                {icons.map(({ type }) => {
                  const Icon = sessionTypeIcon(type);
                  return <Icon key={type} className="size-4 md:size-5" aria-hidden />;
                })}
                {sports.length > icons.length && <span className="text-xs">+{sports.length - icons.length}</span>}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

const SHADES = ['bg-muted', 'bg-primary/35', 'bg-primary/65', 'bg-primary'];
const shade = (n) => SHADES[Math.min(n, SHADES.length - 1)];

/** Year: twelve small months, each day shaded by its number of workouts. */
function YearGrid({ period, workouts, today, onPick }) {
  const perDay = new Map();
  for (const w of workouts) perDay.set(w.date, (perDay.get(w.date) || 0) + 1);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {bucketsOf(workouts, 'year', period).map(({ from, to, workouts: count }) => (
          <button
            key={from}
            type="button"
            disabled={from > today}
            onClick={() => onPick(from)}
            aria-label={`${monthName(from)}: ${plural(count, 'workout')}. Open month`}
            className="self-start rounded-lg p-2 text-left outline-none enabled:hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
          >
            <span className="flex items-baseline justify-between text-sm font-medium">
              {shortMonth(from)}
              {count > 0 && <span className="text-xs font-normal tabular-nums text-muted-foreground">{count}</span>}
            </span>
            <span className="mt-1.5 grid grid-cols-7 gap-0.5">
              {Array.from({ length: Number(to.slice(8)) }, (_, i) => {
                const date = addDays(from, i);
                return (
                  <span
                    key={date}
                    className={cn('aspect-square rounded-[3px]', shade(perDay.get(date) || 0))}
                    style={i === 0 ? { gridColumnStart: ((weekdayOf(from) + 6) % 7) + 1 } : undefined}
                  />
                );
              })}
            </span>
          </button>
        ))}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground" aria-label="Workouts per day">
        {['No workouts', '1', '2', '3 or more'].map((label, n) => (
          <li key={label} className="flex items-center gap-1.5">
            <span className={cn('size-3.5 rounded-[3px]', shade(n))} aria-hidden />
            {label}
          </li>
        ))}
      </ul>
    </>
  );
}

function Card({ title, action, children }) {
  return (
    <section className="rounded-2xl border bg-card p-4" aria-label={title}>
      <div className="mb-3 flex min-h-10 items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Axis labels that fit on a phone: every weekday, a few days of a month, or month initials. */
function tick(unit, { from }) {
  if (unit === 'week') return WEEKDAYS_SHORT[weekdayOf(from)];
  if (unit === 'year') return shortMonth(from).slice(0, 1);
  const day = Number(from.slice(8));
  return day % 7 === 1 ? day : '';
}

function SportRows({ workouts, measure, miles, selected, onSelect }) {
  const rows = bySport(workouts, measure);
  const total = rows.reduce((n, r) => n + r[measure], 0);
  return (
    <ul className="-mx-2 space-y-1">
      {rows.map((r) => {
        const Icon = sessionTypeIcon(r.type);
        const share = total ? (r[measure] / total) * 100 : 0;
        const details = ['workouts', 'movingSec', 'distanceM', measure]
          .filter((key, i, all) => r[key] > 0 && all.indexOf(key) === i)
          .map((key) => formatMeasure(key, r[key], miles));
        return (
          <li key={r.type}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(selected ? '' : r.type)}
              className="flex w-full items-center gap-3 rounded-lg p-2 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{r.type}</span>
                  <span className="tabular-nums text-muted-foreground">{share > 0 && share < 1 ? '<1' : Math.round(share)}%</span>
                </span>
                <span className="mt-1 block h-1.5 rounded-full bg-muted" aria-hidden>
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">{details.join(' · ')}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Results({ data, filter, setType, clearFilters, onPickDay, onPickMonth }) {
  const [wanted, setMeasure] = useState('workouts');
  // Everything below uses the loaded period, so numbers and labels always belong together.
  const { unit, period, today } = data;
  const workouts = filterWorkouts(data.workouts, filter);
  const comparison = comparisonOf(unit, period, today);
  const before = totalsOf(within(filterWorkouts(data.before, filter), comparison));
  const totals = totalsOf(workouts);
  const miles = usesMiles(data.workouts);
  const measures = CHART_MEASURES.filter((key) => key === 'workouts' || totals[key] > 0);
  const measure = measures.includes(wanted) ? wanted : 'workouts';
  const filtered = !!(filter.type || filter.kind);

  const bars = bucketsOf(workouts, unit, period).map((b) => ({
    key: b.from,
    label: unit === 'year' ? monthName(b.from) : formatLongDate(b.from),
    tick: tick(unit, b),
    value: b[measure],
  }));

  return (
    <div className="space-y-4">
      {workouts.length > 0 ? (
        <Totals totals={totals} before={before} beforeLabel={periodLabel(unit, comparison)} miles={miles} />
      ) : (
        <div className="rounded-2xl border bg-card">
          <EmptyState
            icon={CalendarDays}
            title="No workouts here"
            description={
              filtered && data.workouts.length > 0
                ? `Nothing matches these filters in ${periodLabel(unit, period)}.`
                : `Nothing logged in ${periodLabel(unit, period)}.`
            }
            action={
              filtered && (
                <Button variant="outline" className="h-11 w-full" onClick={clearFilters}>
                  Clear filters
                </Button>
              )
            }
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <div className={cn((unit === 'year' || !workouts.length) && 'lg:col-span-2')}>
          <Card title={periodLabel(unit, period)}>
            {unit === 'year' ? (
              <YearGrid period={period} workouts={workouts} today={today} onPick={onPickMonth} />
            ) : (
              <DayGrid unit={unit} period={period} workouts={workouts} today={today} onPick={onPickDay} />
            )}
          </Card>
        </div>
        {workouts.length > 0 && (
          <div className={cn('grid gap-4', unit === 'year' && 'lg:col-span-2 lg:grid-cols-2 lg:items-start')}>
            <Card
              title={unit === 'year' ? 'Per month' : 'Per day'}
              action={
                measures.length > 1 && (
                  <div className="w-36">
                    <NativeSelect aria-label="Show" value={measure} onChange={(e) => setMeasure(e.target.value)}>
                      {measures.map((key) => (
                        <option key={key} value={key}>
                          {MEASURE_LABELS[key]}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                )
              }
            >
              <TrendChart
                key={`${unit}${period.from}`}
                bars={bars}
                format={(v) => formatMeasure(measure, v, miles)}
                label={`${MEASURE_LABELS[measure]} ${unit === 'year' ? 'per month' : 'per day'}`}
              />
            </Card>
            <Card
              title={`By sport: share of ${MEASURE_LABELS[measure].toLowerCase()}`}
              action={
                filter.type && (
                  <Button variant="ghost" className="h-10 px-3" onClick={() => setType('')}>
                    Show all
                  </Button>
                )
              }
            >
              <SportRows workouts={workouts} measure={measure} miles={miles} selected={!!filter.type} onSelect={setType} />
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

export function CalendarView() {
  const [unit, setUnit] = useState('month');
  const [date, setDate] = useState(() => {
    const now = new Date();
    return toDateStr(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const [type, setType] = useState('');
  const [kind, setKind] = useState('');
  const [picked, setPicked] = useState(null);
  const { data, isError, isPlaceholderData, refetch } = useAnalytics(unit, date);
  const now = new Date();
  const today = data?.today ?? toDateStr(now.getFullYear(), now.getMonth(), now.getDate());

  // Going back to a smaller period from the one with today in it returns to today.
  const changeUnit = (next) => {
    const period = periodOf(unit, date);
    if (today >= period.from && today <= period.to) setDate(today);
    setUnit(next);
  };

  return (
    <>
      <TopBar title="Calendar" subtitle="Your training in numbers" size="wide" />
      <Container as="main" size="wide" className="space-y-4 pt-2 pb-8">
        <Filters
          unit={unit}
          setUnit={changeUnit}
          date={date}
          setDate={setDate}
          today={today}
          types={data?.types ?? []}
          type={type}
          setType={setType}
          kind={kind}
          setKind={setKind}
        />
        {isError && (!data || isPlaceholderData) ? (
          <EmptyState
            icon={CloudOff}
            title="Could not load your workouts"
            action={
              <Button variant="outline" className="h-11 w-full" onClick={() => refetch()}>
                Try again
              </Button>
            }
          />
        ) : !data ? (
          <div className="space-y-4">
            <Skeleton className="h-52 rounded-2xl" />
            <Skeleton className="h-80 rounded-2xl" />
          </div>
        ) : (
          <div className={cn('transition-opacity', isPlaceholderData && 'opacity-50')} aria-busy={isPlaceholderData}>
            <Results
              data={data}
              filter={{ type, kind }}
              setType={setType}
              clearFilters={() => {
                setType('');
                setKind('');
              }}
              onPickDay={setPicked}
              onPickMonth={(from) => {
                setUnit('month');
                setDate(from);
              }}
            />
          </div>
        )}
      </Container>
      <DaySheet date={picked} onOpenChange={(o) => !o && setPicked(null)} />
    </>
  );
}
