'use client';

import {
  BedDouble,
  Droplets,
  Flame,
  Footprints,
  Leaf,
  Moon,
  Salad,
  Snowflake,
  Sparkles,
  StretchHorizontal,
  Sun,
  Wind,
} from 'lucide-react';
import { SessionTypeBadge } from '@/components/session-type-badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useHistory, usePlans, useStats } from '@/lib/queries';
import { WEEKDAYS, WEEKDAYS_SHORT, addDays, itemSummary, weekdayOf } from '@/lib/format';
import { cn } from '@/lib/utils';

const HEADLINES = [
  'Recovery is part of the plan',
  'Muscles grow on rest days',
  'Recharge today, perform tomorrow',
  'Slow day, strong body',
  'Today you rebuild',
  'Rest is training too',
];

const TIPS = [
  { icon: BedDouble, title: 'Prioritise sleep', text: 'Aim for 7–9 hours tonight. Most of your repair happens while you sleep.' },
  { icon: Droplets, title: 'Hydrate', text: 'Keep a bottle nearby and sip through the day. Pale-yellow is the goal.' },
  { icon: Footprints, title: 'Take an easy walk', text: '20–30 relaxed minutes boosts blood flow and speeds recovery without adding fatigue.' },
  { icon: StretchHorizontal, title: 'Mobility minutes', text: 'Ten minutes of gentle stretching for hips, hamstrings and shoulders keeps you moving well.' },
  { icon: Salad, title: 'Fuel the repair', text: 'Get protein in every meal and plenty of colourful veg. Rest days still need fuel.' },
  { icon: Wind, title: 'Breathe slowly', text: 'Try 4 seconds in, 6 seconds out for two minutes to switch into recovery mode.' },
  { icon: Snowflake, title: 'Check in with your body', text: 'Notice any niggles. Sore is normal; sharp or lingering pain is worth easing off.' },
  { icon: Sun, title: 'Get some daylight', text: 'Morning light helps your sleep rhythm, and better sleep means better training.' },
  { icon: Leaf, title: 'Unplug a little', text: 'Mental rest counts too. Read, cook, or spend time outside.' },
];

/** Stable pick per date (same tip all day, a different one tomorrow). */
function pickFor(dateStr, list, salt = 0) {
  const n = Number(dateStr.replaceAll('-', '')) + salt;
  return list[n % list.length];
}

const STATUS_DOT = {
  done: 'bg-primary text-primary-foreground',
  partial: 'bg-primary/25',
  missed: 'border-2 border-dashed border-muted-foreground/45',
  pending: 'ring-2 ring-primary ring-inset',
  rest: 'bg-muted',
  future: 'border border-border',
  untracked: 'border border-border',
};
const STATUS_LABEL = {
  done: 'done',
  partial: 'partly done',
  missed: 'missed',
  pending: 'to do',
  rest: 'rest',
  future: 'upcoming',
  untracked: 'not tracked',
};

function Hero({ date }) {
  const headline = pickFor(date, HEADLINES, 3);
  return (
    <section className="relative flex flex-col items-center overflow-hidden rounded-3xl border bg-gradient-to-b from-primary/10 via-primary/[0.03] to-transparent px-6 py-10 text-center md:py-14">
      <div className="relative flex size-36 items-center justify-center md:size-44" aria-hidden>
        <span className="absolute inset-0 rounded-full bg-primary/10 motion-safe:animate-breathe" />
        <span className="absolute inset-5 rounded-full bg-primary/15 motion-safe:animate-breathe [animation-delay:-2s]" />
        <span className="relative flex size-20 items-center justify-center rounded-full bg-background shadow-sm md:size-24">
          <Moon className="size-9 text-primary md:size-11" strokeWidth={1.75} />
        </span>
        <Sparkles className="absolute right-3 top-4 size-5 text-primary/60" />
      </div>
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.2em] text-primary">Rest day</p>
      <h2 className="mt-2 text-balance text-2xl font-semibold tracking-tight md:text-3xl">{headline}</h2>
      <p className="mt-2 max-w-sm text-balance text-sm text-muted-foreground">
        Nothing planned today. Let your body absorb the work you&apos;ve put in.
      </p>
      <p className="mt-4 text-xs text-muted-foreground/80 motion-safe:block motion-reduce:hidden">
        Breathe with the circle: in as it grows, out as it shrinks.
      </p>
    </section>
  );
}

function Tip({ date }) {
  const tip = pickFor(date, TIPS);
  const Icon = tip.icon;
  return (
    <section className="flex gap-4 rounded-2xl border bg-card p-4">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Recovery tip</p>
        <h3 className="mt-0.5 font-semibold">{tip.title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{tip.text}</p>
      </div>
    </section>
  );
}

function Streak() {
  const { data: s } = useStats();
  if (!s) return <Skeleton className="h-20 rounded-2xl" />;
  const n = s.currentStreak;
  return (
    <section className="flex items-center gap-4 rounded-2xl border bg-card p-4">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Flame className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        {n > 0 ? (
          <>
            <h3 className="font-semibold">
              Your {n}-day streak is safe
            </h3>
            <p className="text-sm text-muted-foreground">Rest days never break it. Enjoy the break.</p>
          </>
        ) : (
          <>
            <h3 className="font-semibold">Fresh start tomorrow</h3>
            <p className="text-sm text-muted-foreground">Rest up today, then begin a new streak with your next session.</p>
          </>
        )}
      </div>
    </section>
  );
}

function NextUp({ date }) {
  const { data: plans } = usePlans();
  if (!plans) return <Skeleton className="h-32 rounded-2xl" />;
  const plan = plans.find((p) => p.isActive);
  if (!plan) return null;

  const today = weekdayOf(date);
  let next = null;
  for (let i = 1; i <= 7; i++) {
    const wd = (today + i) % 7;
    const sessions = plan.days.find((d) => d.weekday === wd)?.sessions || [];
    if (sessions.length) {
      next = { inDays: i, weekday: wd, sessions };
      break;
    }
  }
  if (!next) return null;

  const when = next.inDays === 1 ? 'Tomorrow' : WEEKDAYS[next.weekday];
  return (
    <section className="rounded-2xl border bg-card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Next up · {when}</p>
      <ul className="mt-3 space-y-4">
        {next.sessions.map((s) => (
          <li key={s._id}>
            <div className="flex flex-wrap items-center gap-2">
              <SessionTypeBadge type={s.type} />
              <h3 className="font-semibold">{s.title || s.type}</h3>
            </div>
            {s.items.length > 0 && (
              <ul className="mt-2 space-y-1 text-sm">
                {s.items.slice(0, 4).map((item) => (
                  <li key={item._id} className="flex gap-2">
                    <span className="truncate">{item.name}</span>
                    {itemSummary(item) && (
                      <span className="shrink-0 text-muted-foreground">· {itemSummary(item)}</span>
                    )}
                  </li>
                ))}
                {s.items.length > 4 && (
                  <li className="text-muted-foreground">+{s.items.length - 4} more</li>
                )}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Week({ date }) {
  const monday = addDays(date, -((weekdayOf(date) + 6) % 7));
  const { data: days } = useHistory(monday, addDays(monday, 6));
  return (
    <section className="rounded-2xl border bg-card p-4" aria-label="This week">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">This week</p>
      <ol className="mt-3 grid grid-cols-7 gap-1.5 text-center">
        {(days || Array.from({ length: 7 }, (_, i) => ({ date: addDays(monday, i), status: 'future' }))).map((d) => {
          const isToday = d.date === date;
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
                title={`${WEEKDAYS[weekdayOf(d.date)]}: ${STATUS_LABEL[d.status]}`}
                aria-label={`${WEEKDAYS[weekdayOf(d.date)]}: ${STATUS_LABEL[d.status]}${isToday ? ' (today)' : ''}`}
              />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Today's screen on a rest day: calm hero, tip, streak reassurance, next workout, week glance. */
export function RestDay({ date }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start">
      <div className="space-y-4">
        <Hero date={date} />
        <Tip date={date} />
      </div>
      <div className="space-y-4">
        <Streak />
        <NextUp date={date} />
        <Week date={date} />
      </div>
    </div>
  );
}
