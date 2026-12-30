'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * One bar per day or month. Hover, focus or tap a bar to read it above the chart;
 * arrow keys move between bars. `bars`: `[{ key, label, tick, value }]`, `tick` being its axis label, if any.
 */
export function TrendChart({ bars, format, label }) {
  const [picked, setPicked] = useState(null);
  const max = Math.max(...bars.map((b) => b.value));
  const best = bars.findIndex((b) => b.value === max);
  const active = bars[picked] ? picked : null;
  const shown = bars[active ?? best];

  const onKeyDown = (e) => {
    const next = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const button = next && e.currentTarget.querySelectorAll('button')[(active ?? best) + next];
    if (!button) return;
    e.preventDefault();
    button.focus();
  };

  return (
    <div>
      <p className="text-sm" aria-live="polite">
        <span className="font-semibold">{format(shown.value)}</span>
        <span className="text-muted-foreground">
          {' '}
          · {shown.label}
          {active == null && ' (highest)'}
        </span>
      </p>
      <ol
        aria-label={label}
        className="mt-3 flex h-36 border-b"
        onMouseLeave={() => setPicked(null)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setPicked(null)}
        onKeyDown={onKeyDown}
      >
        {bars.map((b, i) => (
          <li key={b.key} className="min-w-0 flex-1">
            <button
              type="button"
              tabIndex={i === (active ?? best) ? 0 : -1}
              aria-label={`${b.label}: ${format(b.value)}`}
              onMouseEnter={() => setPicked(i)}
              onFocus={() => setPicked(i)}
              onClick={() => setPicked(i)}
              className={cn(
                'flex h-full w-full items-end justify-center rounded-t-md px-px outline-none focus-visible:ring-2 focus-visible:ring-ring',
                i === active && 'bg-muted',
              )}
            >
              <span
                className={cn('w-full max-w-6 rounded-t-[4px]', i === active ? 'bg-primary' : 'bg-primary/70')}
                style={{ height: max ? `${(b.value / max) * 100}%` : 0, minHeight: b.value ? 3 : 0 }}
              />
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-1 flex text-xs text-muted-foreground" aria-hidden>
        {bars.map((b) => (
          <span key={b.key} className="flex min-w-0 flex-1 justify-center overflow-visible whitespace-nowrap">
            {b.tick}
          </span>
        ))}
      </div>
    </div>
  );
}
