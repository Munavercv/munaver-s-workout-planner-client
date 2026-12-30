'use client';

import { createElement, useEffect, useRef, useState } from 'react';
import { Moon } from 'lucide-react';
import { Reveal } from '@/components/landing/reveal';
import { sessionTypeIcon } from '@/lib/session-types';
import { cn } from '@/lib/utils';

const DAYS = [
  { day: 'Mon', type: 'Running' },
  { day: 'Tue', type: 'Cycling' },
  { day: 'Wed', type: 'Rest' },
  { day: 'Thu', type: 'Running' },
  { day: 'Fri', type: 'Mobility' },
  { day: 'Sat', type: 'Cycling' },
  { day: 'Sun', type: 'Rest' },
];

const DURATION = 1400;

/** Counts up to `value` once, when first seen. The server renders the final number. */
function CountUp({ value, suffix = '' }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let frame;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        setShown(0);
        return;
      }
      observer.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(Math.max((now - start) / DURATION, 0), 1);
        setShown(Math.round(value * (1 - (1 - t) ** 3)));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return (
    <span ref={ref} className="tabular-nums">
      <span aria-hidden>
        {shown}
        {suffix}
      </span>
      <span className="sr-only">
        {value}
        {suffix}
      </span>
    </span>
  );
}

const STATS = [
  { label: 'day streak', value: 12 },
  { label: 'km this week', value: 118 },
  { label: 'level', value: 7 },
];

/** Made-up numbers in the style of the History page; `headingClass` is the display font. */
export function ExampleWeek({ headingClass }) {
  return (
    <Reveal className="rounded-3xl border border-white/10 bg-card p-5 sm:p-10">
      <p className="text-sm text-muted-foreground">Example week</p>
      <ol className="mt-6 grid grid-cols-7 gap-2 sm:gap-4">
        {DAYS.map(({ day, type }, i) => (
          <li key={day} className="flex min-w-0 flex-col items-center gap-2">
            <span className="relative aspect-square w-full max-w-20 rounded-full bg-muted">
              {type === 'Rest' ? (
                <Moon className="absolute inset-0 m-auto size-[38%] text-muted-foreground" aria-hidden />
              ) : (
                <span
                  className="reveal-dot absolute inset-0 flex items-center justify-center rounded-full bg-primary text-primary-foreground"
                  style={{ transitionDelay: `${200 + i * 130}ms` }}
                >
                  {createElement(sessionTypeIcon(type), { className: 'size-[42%]', 'aria-hidden': true })}
                </span>
              )}
            </span>
            <span className="text-xs font-medium sm:text-sm">{day}</span>
            <span className="hidden text-xs text-muted-foreground sm:block">{type}</span>
          </li>
        ))}
      </ol>
      <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-white/10 pt-8">
        {STATS.map(({ label, value, suffix }) => (
          <div key={label} className="flex flex-col-reverse text-center">
            <dt className="text-sm text-muted-foreground sm:text-base">{label}</dt>
            <dd className={cn(headingClass, 'text-[clamp(3rem,10vw,7rem)] leading-none')}>
              <CountUp value={value} suffix={suffix} />
            </dd>
          </div>
        ))}
      </dl>
    </Reveal>
  );
}
