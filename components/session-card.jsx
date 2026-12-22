'use client';

import { useState } from 'react';
import { Check, CircleCheck, PencilLine, PlayCircle, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { NumInput } from '@/components/num-input';
import { Sheet, SheetContent } from '@/components/sheet';
import { SessionTypeBadge } from '@/components/session-type-badge';
import { ExerciseSheet } from '@/components/exercise-sheet';
import { itemSummary } from '@/lib/format';
import { resultFields, targetMetrics, withActual } from '@/lib/metrics';
import { cn } from '@/lib/utils';

const small = 'h-10 px-2 text-base md:text-sm';

function Field({ label, children }) {
  return (
    <label className="block min-w-0">
      <span className="mb-0.5 block truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  );
}

function Checkbox({ checked, onClick, label }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      className="-m-2 flex size-10 shrink-0 items-center justify-center rounded-lg hover:bg-muted"
    >
      <span
        className={cn(
          'flex size-6 items-center justify-center rounded-md border-2 transition-colors',
          checked ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
        )}
      >
        {checked && <Check className="size-4" strokeWidth={3} />}
      </span>
    </button>
  );
}

/** One item in the results form: done tick + what was actually done, prefilled from the target. */
function ResultRow({ item, sessionType, row, onChange }) {
  const set = (patch) => onChange({ ...row, ...patch });
  const fields = resultFields(item, sessionType);
  const target = itemSummary(item);

  const inputs = {
    sets: (
      <Field key="sets" label="Sets">
        <NumInput value={row.sets} onChange={(v) => set({ sets: v })} className={small} aria-label={`${item.name} sets`} />
      </Field>
    ),
    reps: (
      <Field key="reps" label="Reps">
        <Input value={row.reps || ''} maxLength={20} onChange={(e) => set({ reps: e.target.value })} className={small} aria-label={`${item.name} reps`} />
      </Field>
    ),
    weight: (
      <Field key="weight" label="Weight">
        <Input value={row.weight || ''} maxLength={20} onChange={(e) => set({ weight: e.target.value })} placeholder="20kg" className={small} aria-label={`${item.name} weight`} />
      </Field>
    ),
    min: (
      <Field key="min" label="Min">
        <NumInput
          value={row.durationSec}
          scale={60}
          decimal
          onChange={(v) => set({ durationSec: v == null ? null : Math.round(v) })}
          className={small}
          aria-label={`${item.name} minutes`}
        />
      </Field>
    ),
    distance: (
      <Field key="distance" label="Distance">
        <div className="flex gap-1">
          <NumInput value={row.distance} decimal onChange={(v) => set({ distance: v })} className={cn(small, 'min-w-0 flex-1')} aria-label={`${item.name} distance`} />
          <select
            value={row.distanceUnit || 'km'}
            onChange={(e) => set({ distanceUnit: e.target.value })}
            aria-label={`${item.name} distance unit`}
            className="h-10 shrink-0 rounded-lg border border-input bg-transparent px-1.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
          >
            <option value="km">km</option>
            <option value="mi">mi</option>
            <option value="m">m</option>
          </select>
        </div>
      </Field>
    ),
  };

  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <Checkbox checked={row.done} onClick={() => set({ done: !row.done })} label={`${item.name} done`} />
        <div className="min-w-0 flex-1">
          <p className={cn('font-medium leading-tight', !row.done && 'text-muted-foreground')}>{item.name}</p>
          {target && <p className="text-xs text-muted-foreground">Target: {target}</p>}
        </div>
      </div>
      {row.done && fields.length > 0 && (
        <div
          className={cn(
            'mt-2 grid gap-2 pl-9',
            fields.length === 1 ? 'grid-cols-1' : fields.includes('distance') ? 'grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]' : 'grid-cols-3',
          )}
        >
          {fields.map((f) => inputs[f])}
        </div>
      )}
    </li>
  );
}

/**
 * "Mark session done" form: each item prefilled with today's target (or what was
 * recorded before), editable, plus a rating and notes.
 */
function CompleteSheet({ open, onOpenChange, session, log, onSave, pending }) {
  const done = !!log?.completed;
  const [rows, setRows] = useState(() => {
    const ticked = new Set(log?.itemsDone || []);
    const actuals = new Map((log?.actuals || []).map((a) => [a.item, a]));
    return Object.fromEntries(
      session.items.map((item) => [
        item._id,
        {
          // Editing, or ticked during the workout: keep those ticks. Otherwise assume all done.
          done: done || ticked.size ? ticked.has(item._id) : true,
          ...targetMetrics(withActual(item, actuals.get(item._id))),
        },
      ]),
    );
  });
  const [notes, setNotes] = useState(log?.notes || '');
  const [rating, setRating] = useState(log?.rating || null);

  const save = () => {
    const doneItems = session.items.filter((i) => rows[i._id].done);
    onSave({
      completed: true,
      itemsDone: doneItems.map((i) => i._id),
      actuals: doneItems.map((i) => {
        const r = rows[i._id];
        return {
          item: i._id,
          sets: r.sets,
          reps: r.reps || '',
          weight: r.weight || '',
          durationSec: r.durationSec,
          distance: r.distance,
          distanceUnit: r.distanceUnit || 'km',
        };
      }),
      notes,
      rating,
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={done ? 'Edit results' : 'How did it go?'}
        description={session.items.length ? 'Prefilled with the planned targets. Change anything that went differently.' : undefined}
        footer={
          <Button className="h-12 w-full text-base" disabled={pending} onClick={save}>
            <Check className="size-5" aria-hidden /> {done ? 'Save results' : 'Complete session'}
          </Button>
        }
      >
        <div className="space-y-5">
          {session.items.length > 0 && (
            <ul className="divide-y">
              {session.items.map((item) => (
                <ResultRow
                  key={item._id}
                  item={item}
                  sessionType={session.type}
                  row={rows[item._id]}
                  onChange={(row) => setRows((r) => ({ ...r, [item._id]: row }))}
                />
              ))}
            </ul>
          )}

          <div className="space-y-3">
            <div role="radiogroup" aria-label="Rating" className="flex justify-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n} star${n > 1 ? 's' : ''}`}
                  onClick={() => setRating(rating === n ? null : n)}
                  className="flex size-11 items-center justify-center rounded-full hover:bg-muted"
                >
                  <Star
                    className={cn('size-7', rating && n <= rating ? 'fill-primary text-primary' : 'text-muted-foreground')}
                    aria-hidden
                  />
                </button>
              ))}
            </div>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="How you felt, anything to remember… (optional)"
              rows={3}
              maxLength={1000}
              className="text-base md:text-sm"
              aria-label="Notes"
            />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * One session on a given day: items with optional per-item ticks, demo videos,
 * and "Mark session done", which opens the results form.
 */
export function SessionCard({ session, exercises = {}, date, editable, onUpdate, pending }) {
  const log = session.log;
  const done = !!log?.completed;
  const itemsDone = new Set(log?.itemsDone || []);
  const actuals = new Map((log?.actuals || []).map((a) => [a.item, a]));
  const [demo, setDemo] = useState(null); // { item, exercise }
  const [formOpen, setFormOpen] = useState(false);

  const update = (body) => onUpdate({ date, sessionId: session._id, ...body });

  const toggleItem = (itemId) => {
    if (!editable) return;
    const next = new Set(itemsDone);
    next.has(itemId) ? next.delete(itemId) : next.add(itemId);
    update({ itemsDone: [...next] });
  };

  const tickedCount = session.items.filter((i) => itemsDone.has(i._id)).length;

  return (
    <article
      className={cn(
        'flex flex-col rounded-2xl border bg-card transition-colors',
        done && 'border-primary/50 bg-primary/[0.03]',
      )}
    >
      <header className="flex items-start justify-between gap-3 p-4 pb-2">
        <div className="min-w-0">
          <SessionTypeBadge type={session.type} />
          <h2 className="mt-2 text-lg font-semibold leading-tight">{session.title || session.type}</h2>
          {!session.scheduled && (
            <p className="mt-1 text-xs text-muted-foreground">From an earlier version of your plan</p>
          )}
        </div>
        {done ? (
          <span className="flex shrink-0 items-center gap-1">
            {log?.rating ? (
              <span className="text-sm text-primary" aria-label={`Rated ${log.rating} of 5`}>
                {'★'.repeat(log.rating)}
              </span>
            ) : null}
            <CircleCheck className="size-7 animate-in zoom-in-50 text-primary" aria-label="Done" />
          </span>
        ) : session.items.length > 0 ? (
          <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
            {tickedCount}/{session.items.length}
          </span>
        ) : null}
      </header>

      {session.notes && <p className="px-4 pb-2 text-sm text-muted-foreground whitespace-pre-line">{session.notes}</p>}

      {session.items.length > 0 && (
        <ul className="divide-y px-2">
          {session.items.map((item) => {
            const ticked = itemsDone.has(item._id);
            const exercise = item.exercise ? exercises[item.exercise] : null;
            const hasDemo = !!exercise?.media?.length;
            const target = itemSummary(item);
            const actual = done && ticked && actuals.has(item._id) ? itemSummary(withActual(item, actuals.get(item._id))) : null;
            // After completion show what was actually done; keep the target visible when it differs.
            const summary = actual ?? target;
            const differs = actual != null && actual !== target;
            return (
              <li key={item._id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => toggleItem(item._id)}
                  disabled={!editable}
                  aria-pressed={ticked}
                  className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted/60 disabled:hover:bg-transparent"
                >
                  <span
                    className={cn(
                      'flex size-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors',
                      ticked ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
                    )}
                    aria-hidden
                  >
                    {ticked && <Check className="size-4" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={cn(
                        'block font-medium',
                        ticked && !done && 'text-muted-foreground line-through decoration-1',
                        done && !ticked && 'text-muted-foreground',
                      )}
                    >
                      {item.name}
                    </span>
                    {summary && (
                      <span className={cn('block text-sm', differs ? 'font-medium text-foreground' : 'text-muted-foreground')}>
                        {summary}
                      </span>
                    )}
                    {differs && target && (
                      <span className="block text-xs text-muted-foreground">target {target}</span>
                    )}
                    {item.notes && <span className="block text-xs text-muted-foreground/80">{item.notes}</span>}
                  </span>
                </button>
                {(hasDemo || exercise?.cues) && (
                  <button
                    type="button"
                    onClick={() => setDemo({ item, exercise })}
                    aria-label={`Show how to do ${item.name}`}
                    className="flex size-12 shrink-0 items-center justify-center rounded-full text-primary hover:bg-primary/10"
                  >
                    <PlayCircle className="size-6" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {done && log?.notes && (
        <p className="mx-4 mt-2 rounded-lg bg-muted px-3 py-2 text-sm whitespace-pre-line">{log.notes}</p>
      )}

      {editable && (
        <footer className="mt-auto p-4 pt-3">
          {done ? (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <Button variant="outline" onClick={() => setFormOpen(true)} disabled={pending} className="h-12 text-base">
                <PencilLine className="size-5" aria-hidden /> Edit results
              </Button>
              <Button
                variant="ghost"
                onClick={() => update({ completed: false })}
                disabled={pending}
                className="h-12 px-4 text-muted-foreground"
              >
                Undo
              </Button>
            </div>
          ) : (
            <Button onClick={() => setFormOpen(true)} disabled={pending} className="h-12 w-full text-base">
              <Check className="size-5" aria-hidden /> Mark session done
            </Button>
          )}
        </footer>
      )}

      <ExerciseSheet
        open={!!demo}
        onOpenChange={(o) => !o && setDemo(null)}
        exercise={demo?.exercise}
        item={demo?.item}
      />
      {formOpen && (
        <CompleteSheet
          open={formOpen}
          onOpenChange={setFormOpen}
          session={session}
          log={log}
          pending={pending}
          onSave={(body) => {
            update(body);
            setFormOpen(false);
            if (!done) {
              navigator.vibrate?.(30);
              toast.success('Session done. Nice work!');
            } else {
              toast.success('Results saved');
            }
          }}
        />
      )}
    </article>
  );
}
