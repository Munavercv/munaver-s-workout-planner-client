'use client';

import { useRef, useState } from 'react';
import { formatInTimeZone } from 'date-fns-tz';
import { FileUp, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { NumInput } from '@/components/num-input';
import { ActivityFileError, parseActivityFile } from '@/lib/activity-file';
import { browserTimezone, useMe } from '@/lib/auth';
import { formatShortDate } from '@/lib/format';
import { ACTIVITY_LIMITS, activityStats } from '@/lib/metrics';
import { cn } from '@/lib/utils';

function Help() {
  return (
    <div className="space-y-2 rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
      <p>Use the website, not the phone app (on a phone, ask your browser for the desktop site).</p>
      <p>
        <span className="font-medium text-foreground">Strava:</span> open your activity, then ••• → Export Original, or
        Export GPX. For a file with calories you can also add <code>/export_tcx</code> to the end of the activity&apos;s
        address.
      </p>
      <p>
        <span className="font-medium text-foreground">Komoot:</span> open your completed tour, then Download GPX.
      </p>
      <p>Your route stays on this device. Only the numbers are saved.</p>
    </div>
  );
}

/**
 * Fill in results from a Strava/Komoot file. Shows the button, or the imported numbers.
 * `onImport` gets a newly read activity, `onChange` an edited one.
 */
export function ActivityImport({ activity, date, sessionType, miles, note, onImport, onChange, onRemove, className }) {
  const { data: me } = useMe();
  const input = useRef(null);
  const [reading, setReading] = useState(false);
  const [help, setHelp] = useState(false);

  const read = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be picked again
    if (!file) return;
    setReading(true);
    try {
      onImport(await parseActivityFile(file));
    } catch (err) {
      toast.error(err instanceof ActivityFileError ? err.message : 'Could not read that file');
    } finally {
      setReading(false);
    }
  };

  // No `accept`: phones don't know these file types and would grey the files out.
  const picker = <input ref={input} type="file" className="hidden" onChange={read} aria-label="Activity file" />;

  if (!activity) {
    return (
      <div className={cn('space-y-2', className)}>
        {picker}
        <Button type="button" variant="outline" className="h-11 w-full" disabled={reading} onClick={() => input.current.click()}>
          {reading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <FileUp className="size-5" aria-hidden />}
          {reading ? 'Reading file…' : 'Import from Strava or Komoot file'}
        </Button>
        <button
          type="button"
          onClick={() => setHelp((v) => !v)}
          aria-expanded={help}
          className="min-h-9 text-sm text-muted-foreground hover:text-foreground"
        >
          Where do I get the file?
        </button>
        {help && <Help />}
      </div>
    );
  }

  const day = activity.startedAt && formatInTimeZone(activity.startedAt, me?.timezone || browserTimezone(), 'yyyy-MM-dd');
  const stats = activityStats(activity, { sessionType, miles }).filter((s) => s.key !== 'calories');
  return (
    <section aria-label="Imported activity" className={cn('rounded-xl border bg-muted/40 p-3', className)}>
      {picker}
      <div className="flex items-center gap-1">
        <p className="min-w-0 flex-1 truncate font-medium">{activity.name || 'Imported activity'}</p>
        <Button type="button" variant="ghost" className="h-9 text-muted-foreground" disabled={reading} onClick={() => input.current.click()}>
          {reading ? 'Reading…' : 'Replace'}
        </Button>
        <Button type="button" variant="ghost" size="icon" className="size-9 text-muted-foreground" onClick={onRemove} aria-label="Remove imported activity">
          <X className="size-4" aria-hidden />
        </Button>
      </div>
      {day && day !== date && (
        <p role="status" className="mt-1 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-sm">
          This activity is from {formatShortDate(day)}, but you&apos;re logging {formatShortDate(date)}.
        </p>
      )}
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.key} className="min-w-0">
            <dt className="truncate text-xs text-muted-foreground">{s.label}</dt>
            <dd className="font-medium tabular-nums">{s.value}</dd>
          </div>
        ))}
        <label className="block min-w-0">
          <span className="block truncate text-xs text-muted-foreground">Calories (kcal)</span>
          <NumInput
            value={activity.calories}
            onChange={(v) => onChange({ ...activity, calories: v == null ? null : Math.min(v, ACTIVITY_LIMITS.calories) })}
            placeholder="Add"
            className="mt-0.5 h-9 px-2 text-base md:text-sm"
          />
        </label>
      </dl>
      {activity.movingSec == null && (
        <p className="mt-2 text-sm text-muted-foreground">This file has no times, so enter the time yourself.</p>
      )}
      {note && <p className="mt-2 text-sm text-muted-foreground">{note}</p>}
    </section>
  );
}
