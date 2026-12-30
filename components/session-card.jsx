'use client';

import { useId, useState } from 'react';
import { CalendarArrowUp, Check, ChevronDown, CircleCheck, CircleSlash, MoreVertical, PencilLine, PlayCircle, Star, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { MoveSheet } from '@/components/move-sheet';
import { SkipSheet } from '@/components/skip-sheet';
import { NumInput } from '@/components/num-input';
import { Sheet, SheetContent } from '@/components/sheet';
import { SessionTypeBadge } from '@/components/session-type-badge';
import { ActivityImport } from '@/components/activity-import';
import { ExerciseSheet } from '@/components/exercise-sheet';
import { SKIP_REASONS, addDays, formatShortDate, itemSummary } from '@/lib/format';
import { useDayMutations } from '@/lib/queries';
import { activityItem, activityStats, fillRow, resultFields, resultRows, resultsBody, withActual } from '@/lib/metrics';
import { repeatsSessionName, resultSummary } from '@/lib/session-items';
import { cn } from '@/lib/utils';

const small = 'h-9 md:h-10 px-2 text-base md:text-sm';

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
  const fields = resultFields(item, sessionType, row.also);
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
            className="h-9 md:h-10 shrink-0 rounded-lg border border-input bg-transparent px-1.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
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
function CompleteSheet({ open, onOpenChange, session, date, log, onSave, pending }) {
  const done = !!log?.completed;
  const [rows, setRows] = useState(() => resultRows(session, log));
  const [activity, setActivity] = useState(log?.activity || null);
  const [filled, setFilled] = useState(null); // { before, after }: the row an import changed
  const target = activityItem(session.items, session.type);

  const importActivity = (next) => {
    setActivity(next);
    if (!target) return;
    const row = rows[target._id];
    const after = fillRow(row, next);
    setRows((r) => ({ ...r, [target._id]: after }));
    setFilled({ before: row === filled?.after ? filled.before : row, after });
  };
  const removeActivity = () => {
    setActivity(null);
    // Take the imported numbers back out, unless they were edited since.
    if (filled && rows[target._id] === filled.after) setRows((r) => ({ ...r, [target._id]: filled.before }));
    setFilled(null);
  };
  const [notes, setNotes] = useState(log?.notes || '');
  const [rating, setRating] = useState(log?.rating || null);

  const save = () => onSave({ ...resultsBody(session, rows), activity, notes, rating });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={done ? 'Edit results' : 'How did it go?'}
        description={session.items.length ? 'Prefilled with the planned targets. Change anything that went differently.' : undefined}
        footer={
          <Button className="h-11 md:h-12 w-full text-base" disabled={pending} onClick={save}>
            <Check className="size-5" aria-hidden /> {done ? 'Save results' : 'Complete session'}
          </Button>
        }
      >
        <div className="space-y-5">
          <ActivityImport
            activity={activity}
            date={date}
            sessionType={session.type}
            miles={target?.distanceUnit === 'mi'}
            note={!target && session.items.length > 0 ? "The items below weren't changed: the file covers the whole session." : null}
            onImport={importActivity}
            onChange={setActivity}
            onRemove={removeActivity}
          />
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

const failed = (e) => toast.error(e.message || 'Could not save');

/** "⋯" menu on an unfinished session: move it or skip it, this one time. */
function SessionMenu({ session, date, today }) {
  const { change, undoChange, startBreak } = useDayMutations();
  const [sheet, setSheet] = useState(null); // 'move' | 'skip'
  const close = () => setSheet(null);
  const name = session.title || session.type;
  const pending = change.isPending || startBreak.isPending;
  // A missed session is most likely done today; today's goes to tomorrow.
  const quick = date < today ? { to: today, label: 'today' } : { to: addDays(today, 1), label: 'tomorrow' };
  const movable = date >= addDays(today, -7);

  const undo = {
    label: 'Undo',
    onClick: () => undoChange.mutate({ date, sessionId: session._id }, { onError: failed }),
  };
  // A session that was already moved is tracked by its original day, so there's nothing to undo here.
  const move = (toDate) =>
    change.mutate(
      { date, sessionId: session._id, kind: 'move', toDate },
      {
        onSuccess: () => {
          close();
          toast.success(`${name} moved to ${formatShortDate(toDate)}`, session.movedFrom ? {} : { action: undo });
        },
        onError: failed,
      },
    );
  const skip = (reason) =>
    change.mutate(
      { date, sessionId: session._id, kind: 'skip', reason },
      {
        onSuccess: () => {
          close();
          toast.success(`${name} skipped`, { action: undo });
        },
        onError: failed,
      },
    );
  const pause = (body) =>
    startBreak.mutate(body, {
      onSuccess: () => {
        close();
        toast.success(`Break set until ${formatShortDate(body.to)}`);
      },
      onError: failed,
    });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" className="size-10" disabled={pending} aria-label={`Move or skip ${name}`} />}
        >
          <MoreVertical className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {movable && (
            <>
              <DropdownMenuItem className="h-11" onClick={() => move(quick.to)}>
                <CalendarArrowUp /> Move to {quick.label}
              </DropdownMenuItem>
              <DropdownMenuItem className="h-11" onClick={() => setSheet('move')}>
                <CalendarArrowUp /> Move to another day…
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuItem className="h-11" onClick={() => setSheet('skip')}>
            <CircleSlash /> Skip…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {sheet === 'move' && (
        <MoveSheet open onOpenChange={close} session={session} date={date} today={today} pending={pending} onMove={move} />
      )}
      {sheet === 'skip' && (
        <SkipSheet open onOpenChange={close} session={session} date={date} pending={pending} onSkip={skip} onBreak={pause} />
      )}
    </>
  );
}

/** Slim row for a session that was skipped or moved away. */
export function ChangedRow({ session, date, editable, onDoAnyway }) {
  const { undoChange } = useDayMutations();
  const { kind, reason, toDate } = session.change;
  const text = kind === 'move' ? `Moved to ${formatShortDate(toDate)}` : `Skipped · ${SKIP_REASONS[reason]}`;
  const Icon = kind === 'move' ? CalendarArrowUp : CircleSlash;
  return (
    <article className="flex min-h-14 items-center gap-3 rounded-2xl border border-dashed py-1.5 pr-2 pl-4">
      <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1 text-muted-foreground sm:flex sm:items-baseline sm:gap-3">
        <h2 className="truncate font-medium">{session.title || session.type}</h2>
        <p className="shrink-0 text-sm">{text}</p>
      </div>
      {editable &&
        (kind === 'break' ? (
          <Button variant="ghost" className="h-10" onClick={onDoAnyway}>
            Do it anyway
          </Button>
        ) : (
          <Button
            variant="ghost"
            className="h-10"
            disabled={undoChange.isPending}
            onClick={() => undoChange.mutate({ date, sessionId: session._id }, { onError: failed })}
          >
            Undo
          </Button>
        ))}
    </article>
  );
}

/** Menu of a finished session: edit its results, and undo it or delete it if it was an extra. */
function DoneMenu({ session, date, pending, onEdit, onUndo }) {
  const { removeExtra } = useDayMutations();
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="size-10 shrink-0"
              disabled={pending}
              aria-label={`Edit or ${session.extra ? 'delete' : 'undo'} ${session.title || session.type}`}
            />
          }
        >
          <MoreVertical className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem className="h-11" onClick={onEdit}>
            <PencilLine /> Edit results
          </DropdownMenuItem>
          {session.extra ? (
            <DropdownMenuItem className="h-11" variant="destructive" onClick={() => setConfirming(true)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem className="h-11" onClick={onUndo}>
              <Undo2 /> Mark as not done
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete this extra workout?"
        description="Its results and notes are removed for good."
        pending={removeExtra.isPending}
        onConfirm={() =>
          removeExtra.mutate(
            { date, sessionId: session._id },
            { onSuccess: () => toast.success('Extra workout deleted'), onError: failed },
          )
        }
      />
    </>
  );
}

/** A finished session in one row; tap it for the details. `children`: its menu. */
function DoneHeader({ session, open, onToggle, controls, children }) {
  const { title, type, log } = session;
  const details = [title && title !== type && type, resultSummary(session)].filter(Boolean).join(' · ');
  return (
    <div className={cn('flex items-center', children && 'pr-2')}>
      <h3 className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={controls}
          className="flex min-h-14 w-full items-center gap-3 rounded-2xl py-2 pl-4 pr-2 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <CircleCheck className="size-6 shrink-0 animate-in zoom-in-50 text-primary" aria-label="Done" />
          <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-3">
            <span className="block truncate font-medium">{title || type}</span>
            {(details || session.extra) && (
              <span className="block truncate text-sm font-normal text-muted-foreground">
                {session.extra && <span className="sm:hidden">Extra{details && ' · '}</span>}
                {details}
              </span>
            )}
          </span>
          {log.rating ? (
            <span className="flex shrink-0 items-center gap-0.5 text-sm font-normal text-primary" aria-label={`Rated ${log.rating} of 5`}>
              {log.rating}
              <Star className="size-3.5 fill-current" aria-hidden />
            </span>
          ) : null}
          {session.extra && (
            <span className="hidden h-6 shrink-0 items-center rounded-full bg-primary/10 px-2 text-xs font-medium text-primary sm:inline-flex">
              Extra
            </span>
          )}
          <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      </h3>
      {children}
    </div>
  );
}

/**
 * One session on a given day: items with optional per-item ticks, demo videos,
 * and "Mark session done", which opens the results form. Once done it's a row that
 * opens to its results (`defaultOpen`: from the start).
 */
export function SessionCard({ session, exercises = {}, date, today, editable, onUpdate, pending, defaultOpen = false }) {
  const log = session.log;
  const done = !!log?.completed;
  const itemsDone = new Set(log?.itemsDone || []);
  const actuals = new Map((log?.actuals || []).map((a) => [a.item, a]));
  const [demo, setDemo] = useState(null); // { item, exercise }
  const [formOpen, setFormOpen] = useState(false);
  const [popped, setPopped] = useState(null); // item just ticked
  const [expanded, setExpanded] = useState(defaultOpen);
  const bodyId = useId();

  const update = (body) => onUpdate({ date, sessionId: session._id, ...body });

  const toggleItem = (itemId) => {
    if (!editable) return;
    const next = new Set(itemsDone);
    next.has(itemId) ? next.delete(itemId) : next.add(itemId);
    setPopped(next.has(itemId) ? itemId : null);
    update({ itemsDone: [...next] });
  };

  const importedInto = log?.activity && activityItem(session.items, session.type);
  const stats = done && log?.activity
    ? activityStats(log.activity, { sessionType: session.type, miles: importedInto?.distanceUnit === 'mi' })
        // Already shown as that item's result.
        .filter((s) => !(importedInto && itemsDone.has(importedInto._id) && ['distance', 'time'].includes(s.key)))
    : [];
  const origin = session.movedFrom
    ? `Moved from ${formatShortDate(session.movedFrom)}`
    : !session.scheduled && !session.extra && 'From an earlier version of your plan';
  const tickedCount = session.items.filter((i) => itemsDone.has(i._id)).length;

  return (
    <article
      className={cn(
        'flex flex-col rounded-2xl border bg-card transition-colors',
        done && 'border-primary/30 bg-primary/[0.03]',
      )}
    >
      {done ? (
        <DoneHeader session={session} open={expanded} onToggle={() => setExpanded((v) => !v)} controls={bodyId}>
          {editable && (
            <DoneMenu
              session={session}
              date={date}
              pending={pending}
              onEdit={() => setFormOpen(true)}
              onUndo={() => update({ completed: false })}
            />
          )}
        </DoneHeader>
      ) : (
        <header className="flex items-start justify-between gap-3 p-4 pb-2">
          <div className="min-w-0">
            <SessionTypeBadge type={session.type} />
            <h2 className="mt-2 text-lg font-semibold leading-tight">{session.title || session.type}</h2>
            {origin && <p className="mt-1 text-xs text-muted-foreground">{origin}</p>}
          </div>
          <span className="-mt-1.5 -mr-2 flex shrink-0 items-center gap-1">
            {session.items.length > 0 && (
              <span className="text-sm tabular-nums text-muted-foreground">
                {tickedCount}/{session.items.length}
              </span>
            )}
            {editable && session.scheduled && !session.change && (
              <SessionMenu session={session} date={date} today={today} />
            )}
          </span>
        </header>
      )}

      <div id={bodyId} className={cn('flex-1 flex-col', done && !expanded ? 'hidden' : 'flex', done && 'pb-3')}>
        {done && origin && <p className="px-4 pb-2 text-xs text-muted-foreground">{origin}</p>}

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
              // A run named by its session: show its numbers instead of the same name twice.
              const numbersOnly = !!summary && repeatsSessionName(session, item);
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
                        ticked && popped === item._id && 'motion-safe:animate-pop',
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
                        {numbersOnly ? summary : item.name}
                      </span>
                      {summary && !numbersOnly && (
                        <span className={cn('block text-sm', differs ? 'font-medium text-foreground' : 'text-muted-foreground')}>
                          {summary}
                        </span>
                      )}
                      {differs && target && !session.extra && (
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

        {stats.length > 0 && (
          <dl className="mx-4 mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t pt-3 text-sm">
            {stats.map((s) => (
              <div key={s.key} className="flex gap-1.5">
                <dt className="text-muted-foreground">{s.label}</dt>
                <dd className="font-medium tabular-nums">{s.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {done && log?.notes && (
          <p className="mx-4 mt-2 rounded-lg bg-muted px-3 py-2 text-sm whitespace-pre-line">{log.notes}</p>
        )}

        {editable && !done && (
          <footer className="mt-auto p-4 pt-3">
            <Button onClick={() => setFormOpen(true)} disabled={pending} className="h-12 w-full text-base">
              <Check className="size-5" aria-hidden /> Mark session done
            </Button>
          </footer>
        )}
      </div>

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
          date={date}
          log={log}
          pending={pending}
          onSave={(body) => {
            update(body);
            setFormOpen(false);
            // Finishing a session is announced once it's saved (see DaySessions).
            if (done) toast.success('Results saved');
            else navigator.vibrate?.(30);
          }}
        />
      )}
    </article>
  );
}
