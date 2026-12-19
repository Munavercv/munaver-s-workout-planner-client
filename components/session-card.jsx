'use client';

import { useState } from 'react';
import { Check, CircleCheck, MessageSquareText, PlayCircle, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent } from '@/components/sheet';
import { SessionTypeBadge } from '@/components/session-type-badge';
import { ExerciseSheet } from '@/components/exercise-sheet';
import { itemSummary } from '@/lib/format';
import { cn } from '@/lib/utils';

function NoteSheet({ open, onOpenChange, log, onSave, pending }) {
  const [notes, setNotes] = useState(log?.notes || '');
  const [rating, setRating] = useState(log?.rating || null);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title="How did it go?"
        size="sm"
        footer={
          <Button className="h-11 w-full" disabled={pending} onClick={() => onSave({ notes, rating })}>
            Save note
          </Button>
        }
      >
        <div className="space-y-4">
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
            placeholder="Weights used, how you felt, anything to remember…"
            rows={4}
            maxLength={1000}
            className="text-base md:text-sm"
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * One session on a given day: items with optional per-item ticks, demo videos,
 * the big "Mark done" button and an optional note/rating.
 */
export function SessionCard({ session, exercises = {}, date, editable, onUpdate, pending }) {
  const log = session.log;
  const done = !!log?.completed;
  const itemsDone = new Set(log?.itemsDone || []);
  const [demo, setDemo] = useState(null); // { item, exercise }
  const [noteOpen, setNoteOpen] = useState(false);

  const update = (body) => onUpdate({ date, sessionId: session._id, ...body });

  const toggleItem = (itemId) => {
    if (!editable) return;
    const next = new Set(itemsDone);
    next.has(itemId) ? next.delete(itemId) : next.add(itemId);
    update({ itemsDone: [...next] });
  };

  const toggleDone = () => {
    const completed = !done;
    update(completed ? { completed, itemsDone: session.items.map((i) => i._id) } : { completed });
    if (completed) {
      navigator.vibrate?.(30);
      toast.success('Session done. Nice work!');
    }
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
          <CircleCheck className="size-7 shrink-0 animate-in zoom-in-50 text-primary" aria-label="Done" />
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
            const summary = itemSummary(item);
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
                    <span className={cn('block font-medium', ticked && 'text-muted-foreground line-through decoration-1')}>
                      {item.name}
                    </span>
                    {summary && <span className="block text-sm text-muted-foreground">{summary}</span>}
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

      {editable && (
        <footer className="mt-auto space-y-2 p-4 pt-3">
          <Button
            onClick={toggleDone}
            disabled={pending}
            variant={done ? 'outline' : 'default'}
            className="h-12 w-full text-base"
          >
            {done ? 'Undo' : (
              <>
                <Check className="size-5" aria-hidden /> Mark session done
              </>
            )}
          </Button>
          {done && (
            <button
              type="button"
              onClick={() => setNoteOpen(true)}
              className="flex h-10 w-full items-center justify-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <MessageSquareText className="size-4" aria-hidden />
              {log?.notes || log?.rating ? 'Edit note' : 'Add a note'}
              {log?.rating ? ` · ${'★'.repeat(log.rating)}` : ''}
            </button>
          )}
        </footer>
      )}
      {!editable && log?.notes && (
        <p className="m-4 mt-2 rounded-lg bg-muted px-3 py-2 text-sm">{log.notes}</p>
      )}

      <ExerciseSheet
        open={!!demo}
        onOpenChange={(o) => !o && setDemo(null)}
        exercise={demo?.exercise}
        item={demo?.item}
      />
      {noteOpen && (
        <NoteSheet
          open={noteOpen}
          onOpenChange={setNoteOpen}
          log={log}
          pending={pending}
          onSave={(body) => {
            update(body);
            setNoteOpen(false);
          }}
        />
      )}
    </article>
  );
}
