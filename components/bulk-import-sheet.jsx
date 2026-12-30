'use client';

import { useRef, useState } from 'react';
import { formatInTimeZone } from 'date-fns-tz';
import { Check, FileUp, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/native-select';
import { Sheet, SheetContent } from '@/components/sheet';
import { readActivityFiles } from '@/lib/activity-files';
import { browserTimezone, useMe } from '@/lib/auth';
import { WEEKDAYS_SHORT, formatMonth, formatShortDate, weekdayOf } from '@/lib/format';
import { activityStats } from '@/lib/metrics';
import { useBulkImport } from '@/lib/queries';
import { sessionName } from '@/lib/session-items';
import { allSessionTypes } from '@/lib/session-types';

const EXTRA = 'extra';
const UNKNOWN_SPORT = 'Sports'; // until the user picks a type
const PARALLEL_DAYS = 3;
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Like Map.groupBy, which older phones don't have. */
function groupBy(list, keyOf) {
  const groups = new Map();
  for (const x of list) groups.set(keyOf(x), [...(groups.get(keyOf(x)) ?? []), x]);
  return groups;
}

const forPreview = ({ key, date, activity }) => ({
  key,
  date: activity.startedAt ? null : date || null,
  startedAt: activity.startedAt,
  sport: activity.sport,
  distanceM: activity.distanceM,
  movingSec: activity.movingSec,
});

/** Another ticked row already uses this row's session. (Session ids repeat every week.) */
const isTaken = (rows, row, sessionId) =>
  rows.some((r) => r.key !== row.key && r.ticked && r.date === row.date && r.saveAs === sessionId);

/** Rows after changing one, never leaving two ticked rows on the same session. */
function changeRow(rows, key, patch) {
  return rows.map((r) => {
    if (r.key !== key) return r;
    const next = { ...r, ...patch, error: null };
    return next.ticked && next.saveAs !== EXTRA && isTaken(rows, next, next.saveAs) ? { ...next, saveAs: EXTRA } : next;
  });
}

function PickStep({ onFiles }) {
  const input = useRef(null);
  return (
    <div className="space-y-4">
      {/* No `accept`: phones don't know these file types and would grey the files out. */}
      <input
        ref={input}
        type="file"
        multiple
        className="hidden"
        aria-label="Activity files"
        onChange={(e) => {
          const files = [...e.target.files];
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
      <Button variant="outline" className="h-14 w-full text-base" onClick={() => input.current.click()}>
        <FileUp className="size-5" aria-hidden /> Choose files or a ZIP
      </Button>
      <div className="space-y-2 text-sm text-muted-foreground">
        <p>
          <span className="font-medium text-foreground">Everything from Strava:</span> on strava.com, go to Settings → My
          Account → Download or Delete Your Account, and request your archive (this doesn&apos;t delete anything). Strava
          emails you a ZIP. Choose it here as it is.
        </p>
        <p>
          <span className="font-medium text-foreground">Komoot, or just a few:</span> download the FIT, TCX or GPX files
          and choose them together.
        </p>
        <p>You check the list before anything is saved. Your routes stay on this device. Goes back up to one year.</p>
      </div>
    </div>
  );
}

function Progress({ label, done, total, onCancel }) {
  return (
    <div className="space-y-4 py-6 text-center" role="status">
      <Loader2 className="mx-auto size-8 animate-spin text-primary" aria-hidden />
      <p className="font-medium tabular-nums">{total ? `${label} ${Math.min(done + 1, total)} of ${total}` : `${label}…`}</p>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-primary transition-[width]" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
      {onCancel && (
        <Button variant="ghost" className="h-10" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  );
}

function ActivityRow({ row, rows, sessions, types, limits, onChange, onDate }) {
  const { activity, date } = row;
  const stats = activityStats(activity)
    .filter((s) => ['distance', 'time'].includes(s.key))
    .map((s) => s.value)
    .join(' · ');
  const name = activity.name || activity.sport || row.file;
  const day = date && `${WEEKDAYS_SHORT[weekdayOf(date)]} ${formatShortDate(date)}`;

  if (row.status === 'duplicate') {
    return (
      <li className="py-3 pl-9 text-muted-foreground">
        <p className="truncate font-medium">{name}</p>
        <p className="text-sm">{[day, stats].filter(Boolean).join(' · ')}</p>
        <p className="text-sm">{row.duplicateOf ? `Skipped: same activity as ${row.duplicateOf}` : 'Skipped: already imported'}</p>
      </li>
    );
  }

  const chosen = sessions.find((s) => s._id === row.saveAs);
  const label = `${name}${day ? `, ${day}` : ''}`;
  return (
    <li className="flex gap-3 py-3">
      <Checkbox
        checked={row.ticked}
        disabled={!date}
        onCheckedChange={(ticked) => onChange({ ticked })}
        aria-label={`Import ${label}`}
        className="mt-0.5 size-6 rounded-md"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{name}</p>
        <p className="text-sm text-muted-foreground">{[day, stats].filter(Boolean).join(' · ')}</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {!activity.startedAt && (
            <label className="block sm:col-span-2">
              <span className="mb-0.5 block text-xs text-muted-foreground">No date in this file. When was it?</span>
              <Input
                type="date"
                value={date || ''}
                min={limits.earliest}
                max={limits.today}
                onChange={(e) => onDate(e.target.value)}
                className="h-10 text-base md:text-sm"
              />
            </label>
          )}
          {date && sessions.length > 0 && (
            <NativeSelect aria-label={`Save ${label} as`} value={row.saveAs} onChange={(e) => onChange({ saveAs: e.target.value, ticked: true })}>
              {sessions.map((s) => (
                <option key={s._id} value={s._id} disabled={isTaken(rows, row, s._id)}>
                  {s.log?.completed ? `Add stats to: ${sessionName(s)}` : `Planned: ${sessionName(s)}`}
                </option>
              ))}
              <option value={EXTRA}>Extra workout</option>
            </NativeSelect>
          )}
          {date && !chosen && (
            <NativeSelect aria-label={`Type of ${label}`} value={row.type} onChange={(e) => onChange({ type: e.target.value })}>
              {types.map((t) => (
                <option key={t} value={t}>
                  {sessions.length ? t : `Extra: ${t}`}
                </option>
              ))}
            </NativeSelect>
          )}
        </div>
        {chosen?.log?.completed && <p className="mt-1 text-xs text-muted-foreground">Already done. Your results stay as they are.</p>}
        {row.error && (
          <p role="alert" className="mt-1 text-sm text-destructive">
            Not saved: {row.error}
          </p>
        )}
      </div>
    </li>
  );
}

/** Import many past activities: choose files, check where each one goes, save. */
export function BulkImportSheet({ onClose }) {
  const { data: me } = useMe();
  const { preview, save, refresh } = useBulkImport();
  const [step, setStep] = useState('pick'); // pick | reading | review | saving
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [rows, setRows] = useState([]);
  const [sessions, setSessions] = useState({}); // by date
  const [limits, setLimits] = useState({});
  const [left, setLeft] = useState({ failed: [], tooOld: 0, future: 0 });
  const reading = useRef(null);
  const types = allSessionTypes(me?.customSessionTypes);

  const read = async (files) => {
    const controller = new AbortController();
    reading.current = controller;
    setProgress({ done: 0, total: 0 });
    setStep('reading');
    try {
      const { activities, failed } = await readActivityFiles(files, {
        signal: controller.signal,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      // Years of old activities needn't be sent; the server decides about the exact day.
      const cutoff = Date.now() - 368 * 86400_000;
      const recent = activities.filter((a) => !a.activity.startedAt || Date.parse(a.activity.startedAt) >= cutoff);
      const fresh = recent.filter((a) => !a.duplicateOf);
      const result = fresh.length ? await preview(fresh.map(forPreview)) : { activities: [], sessions: {} };
      controller.signal.throwIfAborted();

      const byKey = new Map(result.activities.map((a) => [a.key, a]));
      const next = recent.map((a) => {
        const { status = 'duplicate', date = null, sessionId = null } = byKey.get(a.key) ?? {};
        return {
          ...a,
          status,
          date: date ?? (a.activity.startedAt ? formatInTimeZone(a.activity.startedAt, me?.timezone || browserTimezone(), 'yyyy-MM-dd') : null),
          saveAs: sessionId ?? EXTRA,
          type: a.activity.sport || UNKNOWN_SPORT,
          ticked: status === 'planned' || status === 'extra',
          error: null,
          tried: false, // a save was attempted and failed
        };
      });
      const having = (status) => next.filter((r) => r.status === status).length;
      setLeft({ failed, tooOld: activities.length - recent.length + having('tooOld'), future: having('future') });
      setRows(
        next
          .filter((r) => !['tooOld', 'future'].includes(r.status))
          // Without a date first, as those need an answer; then newest first.
          .sort((a, b) => (b.activity.startedAt ?? '9').localeCompare(a.activity.startedAt ?? '9')),
      );
      setSessions(result.sessions);
      setLimits({ today: result.today, earliest: result.earliest });
      setStep('review');
    } catch (e) {
      if (!controller.signal.aborted) {
        toast.error(e.message || 'Could not read those files');
        setStep('pick');
      }
    }
  };

  const change = (key, patch) => setRows((rs) => changeRow(rs, key, patch));

  const setDate = async (row, date) => {
    change(row.key, { date: date || null, saveAs: EXTRA, ticked: false });
    if (!date) return;
    try {
      const result = await preview([forPreview({ ...row, date })]);
      const [found] = result.activities;
      if (found.status === 'tooOld' || found.status === 'future') {
        change(row.key, { date: null });
        toast.error('Pick a day within the last year');
        return;
      }
      setSessions((s) => ({ ...s, ...result.sessions }));
      // Ignore the answer if another day was picked meanwhile.
      setRows((rs) =>
        rs.find((r) => r.key === row.key)?.date === date
          ? changeRow(rs, row.key, { saveAs: found.sessionId ?? EXTRA, ticked: found.status !== 'stats' })
          : rs,
      );
    } catch (e) {
      toast.error(e.message || 'Could not load that day');
    }
  };

  const chosen = rows.filter((r) => r.ticked && r.status !== 'duplicate');
  const sessionOf = (r) => (r.saveAs === EXTRA ? null : (sessions[r.date] ?? []).find((s) => s._id === r.saveAs));

  const saveAll = async () => {
    setProgress({ done: 0, total: chosen.length });
    setStep('saving');
    const errors = new Map();
    const saved = new Set();

    // A failed save may still have reached the server, so check before trying it again.
    const retries = chosen.filter((r) => r.tried && r.activity.startedAt);
    if (retries.length) {
      try {
        const again = await preview(retries.map(forPreview));
        for (const a of again.activities) if (a.status === 'duplicate') saved.add(a.key);
      } catch (e) {
        toast.error(e.message || 'Could not save');
        setStep('review');
        return;
      }
    }

    // A few days at once, but one activity at a time within a day.
    const days = [...groupBy(chosen.filter((r) => !saved.has(r.key)), (r) => r.date).values()];
    const worker = async () => {
      for (let day = days.shift(); day; day = days.shift()) {
        for (const r of day) {
          try {
            await save({ date: r.date, session: sessionOf(r), type: r.type, activity: r.activity });
            saved.add(r.key);
          } catch (e) {
            errors.set(r.key, e.status ? e.message : 'no connection. Try again.');
          }
          setProgress({ done: saved.size + errors.size, total: chosen.length });
        }
      }
    };
    await Promise.all(Array.from({ length: PARALLEL_DAYS }, worker));
    refresh();

    if (saved.size) toast.success(`${count(saved.size, 'activity', 'activities')} imported`);
    if (!errors.size) return onClose();
    toast.error(`${count(errors.size, 'activity', 'activities')} could not be saved`);
    setRows((rs) => rs.filter((r) => !saved.has(r.key)).map((r) => ({ ...r, error: errors.get(r.key) ?? null, tried: r.tried || errors.has(r.key) })));
    setStep('review');
  };

  const close = () => {
    if (step === 'saving') return; // would hide which ones were saved
    reading.current?.abort();
    onClose();
  };

  const picked = chosen.map(sessionOf);
  const summary = [
    [picked.filter((s) => s && !s.log?.completed).length, 'planned session'],
    [picked.filter((s) => !s).length, 'extra workout'],
    [picked.filter((s) => s?.log?.completed).length, 'finished session gets stats', 'finished sessions get stats'],
  ]
    .filter(([n]) => n)
    .map((args) => count(...args))
    .join(', ');
  const noSport = rows.filter((r) => !r.activity.sport && r.saveAs === EXTRA && r.status !== 'duplicate');
  const months = groupBy(rows, (r) => (r.activity.startedAt ? r.date.slice(0, 7) : ''));

  return (
    <Sheet open onOpenChange={(o) => !o && close()}>
      <SheetContent
        title="Import past activities"
        description={step === 'review' ? 'Check where each one goes, then save.' : 'From Strava, Komoot and most sports watches.'}
        size="lg"
        footer={
          step === 'review' && rows.length > 0 ? (
            <div className="space-y-2">
              <p className="text-center text-sm text-muted-foreground" aria-live="polite">
                {summary ? `${summary}. Your totals, XP and streaks may change.` : 'Nothing selected'}
              </p>
              <Button className="h-11 md:h-12 w-full text-base" disabled={!chosen.length} onClick={saveAll}>
                <Check className="size-5" aria-hidden /> Save {chosen.length ? count(chosen.length, 'activity', 'activities') : ''}
              </Button>
            </div>
          ) : null
        }
      >
        {step === 'pick' && <PickStep onFiles={read} />}
        {step === 'reading' && (
          <Progress
            label="Reading"
            {...progress}
            onCancel={() => {
              reading.current?.abort();
              setStep('pick');
            }}
          />
        )}
        {step === 'saving' && <Progress label="Saving" {...progress} />}
        {step === 'review' && (
          <div className="space-y-4">
            {(left.tooOld > 0 || left.future > 0) && (
              <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                Left out:{' '}
                {[left.tooOld && `${left.tooOld} more than a year old`, left.future && `${left.future} dated in the future`]
                  .filter(Boolean)
                  .join(', ')}
                .
              </p>
            )}
            {left.failed.length > 0 && (
              <details className="rounded-lg bg-muted px-3 py-2 text-sm">
                <summary className="cursor-pointer">{count(left.failed.length, 'file')} could not be read</summary>
                <ul className="mt-2 space-y-1 text-muted-foreground">
                  {left.failed.map((f, i) => (
                    <li key={i} className="break-words">
                      <span className="font-medium">{f.file}</span>: {f.message}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {noSport.length > 1 && (
              <label className="block rounded-lg border p-3 text-sm">
                <span className="mb-1.5 block">{noSport.length} extra workouts don&apos;t say which sport. Set them all to:</span>
                <NativeSelect
                  value={noSport.every((r) => r.type === noSport[0].type) ? noSport[0].type : ''}
                  onChange={(e) => {
                    const keys = new Set(noSport.map((r) => r.key));
                    setRows((rs) => rs.map((r) => (keys.has(r.key) ? { ...r, type: e.target.value } : r)));
                  }}
                >
                  <option value="" disabled>
                    Different types
                  </option>
                  {types.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </NativeSelect>
              </label>
            )}
            {rows.length === 0 && (
              <div className="space-y-3 py-4 text-center">
                <p>No activities to import.</p>
                <Button variant="outline" className="h-11" onClick={() => setStep('pick')}>
                  Choose other files
                </Button>
              </div>
            )}
            {[...months].map(([month, list]) => (
              <section key={month}>
                <h3 className="text-sm font-semibold">
                  {month ? formatMonth(Number(month.slice(0, 4)), Number(month.slice(5)) - 1) : 'Without a date'}
                </h3>
                <ul className="divide-y">
                  {list.map((row) => (
                    <ActivityRow
                      key={row.key}
                      row={row}
                      rows={rows}
                      sessions={sessions[row.date] ?? []}
                      types={types}
                      limits={limits}
                      onChange={(patch) => change(row.key, patch)}
                      onDate={(date) => setDate(row, date)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
