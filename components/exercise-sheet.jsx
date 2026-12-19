'use client';

import { Sheet, SheetContent } from '@/components/sheet';
import { MediaPlayer } from '@/components/media-player';
import { itemSummary } from '@/lib/format';

/** "How do I do this?" — demo video + form cues, opened from Today or the plan. */
export function ExerciseSheet({ open, onOpenChange, exercise, item }) {
  const name = exercise?.name || item?.name || 'Exercise';
  const summary = item ? itemSummary(item) : '';
  const cues = (exercise?.cues || '').split('\n').map((c) => c.trim()).filter(Boolean);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title={name} description={summary || undefined} size="lg">
        <div className="space-y-5">
          {exercise?.media?.length ? (
            <MediaPlayer media={exercise.media} />
          ) : (
            <p className="rounded-lg bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
              No demo saved yet. Add a video in the Library.
            </p>
          )}
          {item?.notes && (
            <p className="rounded-lg border-l-4 border-primary bg-primary/5 px-3 py-2 text-sm">{item.notes}</p>
          )}
          {cues.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold">Form cues</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {cues.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}
          {exercise?.description && (
            <p className="whitespace-pre-line text-sm text-muted-foreground">{exercise.description}</p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
