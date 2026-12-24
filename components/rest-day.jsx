'use client';

import {
  BedDouble,
  Droplets,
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
import { WeekDots } from '@/components/week-dots';
import { useUpcoming } from '@/lib/queries';
import { WEEKDAYS, addDays, itemSummary, weekdayOf } from '@/lib/format';
import { repeatsSessionName } from '@/lib/session-items';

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
        Nothing planned today. Let your body absorb the work you&apos;ve put in. Rest days never break your streak.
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

export function NextUp({ date }) {
  const { data: next, isPending } = useUpcoming();
  if (isPending) return <Skeleton className="h-32 rounded-2xl" />;
  if (!next) return null;

  const when = next.date === addDays(date, 1) ? 'Tomorrow' : WEEKDAYS[weekdayOf(next.date)];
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
                {s.items.slice(0, 4).map((item) => {
                  const summary = itemSummary(item);
                  const numbersOnly = !!summary && repeatsSessionName(s, item);
                  return (
                    <li key={item._id} className="flex gap-2">
                      <span className="truncate">{numbersOnly ? summary : item.name}</span>
                      {summary && !numbersOnly && <span className="shrink-0 text-muted-foreground">· {summary}</span>}
                    </li>
                  );
                })}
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

export function Week({ date }) {
  return (
    <section className="rounded-2xl border bg-card p-4" aria-label="This week">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">This week</p>
      <div className="mt-3">
        <WeekDots date={date} />
      </div>
    </section>
  );
}

/** Today's screen on a rest day: calm hero, tip, next workout, week glance. */
export function RestDay({ date }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start">
      <div className="space-y-4">
        <Hero date={date} />
        <Tip date={date} />
      </div>
      <div className="space-y-4">
        <NextUp date={date} />
        <Week date={date} />
      </div>
    </div>
  );
}
