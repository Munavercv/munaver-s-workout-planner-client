'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CircleCheck, Copy, Film, Pencil, PlayCircle, Plus, Search, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { TopBar } from '@/components/top-bar';
import { Container } from '@/components/container';
import { EmptyState } from '@/components/empty-state';
import { Sheet, SheetContent } from '@/components/sheet';
import { MediaPlayer } from '@/components/media-player';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { useCopyExercise, useDeleteExercise, useExercises } from '@/lib/queries';
import { parseYouTubeId, youTubeThumb } from '@/lib/youtube';
import { cn } from '@/lib/utils';
import { ExerciseFormSheet } from './exercise-form-sheet';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'mine', label: 'Mine' },
  { value: 'shared', label: 'Shared' },
];

function Thumb({ exercise }) {
  const yt = exercise.media.find((m) => m.kind === 'youtube');
  const ytId = yt ? parseYouTubeId(yt.url) : null;
  if (ytId) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={youTubeThumb(ytId)} alt="" loading="lazy" className="size-full object-cover" />;
  }
  const hasVideo = exercise.media.some((m) => m.kind === 'video');
  const Icon = hasVideo ? Film : PlayCircle;
  return (
    <span className="flex size-full items-center justify-center bg-muted">
      <Icon className="size-8 text-muted-foreground/60" aria-hidden />
    </span>
  );
}

function DetailSheet({ exercise, onOpenChange, onEdit, onDelete }) {
  const copy = useCopyExercise();
  const cues = (exercise?.cues || '').split('\n').map((c) => c.trim()).filter(Boolean);

  return (
    <Sheet open={!!exercise} onOpenChange={onOpenChange}>
      {exercise && (
        <SheetContent
          title={exercise.name}
          description={exercise.isOwn ? undefined : 'Shared by the admin'}
          size="lg"
          footer={
            exercise.isOwn ? (
              <div className="flex gap-2">
                <Button variant="destructive" className="h-11 px-4" onClick={onDelete} aria-label="Delete exercise">
                  <Trash2 aria-hidden />
                </Button>
                <Button variant="outline" className="h-11 flex-1" onClick={onEdit}>
                  <Pencil aria-hidden /> Edit
                </Button>
              </div>
            ) : (
              <Button
                variant="outline"
                className="h-11 w-full"
                disabled={copy.isPending}
                onClick={() =>
                  copy.mutate(exercise.id, {
                    onSuccess: () => {
                      toast.success('Copied to your library');
                      onOpenChange(false);
                    },
                    onError: (e) => toast.error(e.message),
                  })
                }
              >
                <Copy aria-hidden /> Copy to my library to edit
              </Button>
            )
          }
        >
          <div className="space-y-5">
            {exercise.media.length ? (
              <MediaPlayer media={exercise.media} />
            ) : (
              <p className="rounded-lg bg-muted px-4 py-6 text-center text-sm text-muted-foreground">No demo video yet.</p>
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
            {exercise.description && <p className="whitespace-pre-line text-sm text-muted-foreground">{exercise.description}</p>}
          </div>
        </SheetContent>
      )}
    </Sheet>
  );
}

export function LibraryView() {
  const { data: exercises, isLoading } = useExercises();
  const remove = useDeleteExercise();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [viewing, setViewing] = useState(null);
  const [editing, setEditing] = useState(null); // exercise | 'new' | null
  const [deleting, setDeleting] = useState(null);

  const hasShared = exercises?.some((e) => !e.isOwn);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (exercises || []).filter(
      (e) =>
        (filter === 'all' || (filter === 'mine' ? e.isOwn : !e.isOwn)) &&
        (!q || e.name.toLowerCase().includes(q)),
    );
  }, [exercises, query, filter]);

  return (
    <>
      <TopBar
        title="Exercise library"
        size="wide"
        actions={
          <Button className="h-10 px-3" onClick={() => setEditing('new')}>
            <Plus className="size-4" aria-hidden /> <span className="hidden sm:inline">Add exercise</span>
            <span className="sm:hidden">Add</span>
          </Button>
        }
      />
      <Container as="main" size="wide" className="pt-2 pb-8">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="aspect-[4/3] rounded-2xl" />
            ))}
          </div>
        ) : !exercises?.length ? (
          <EmptyState
            icon={PlayCircle}
            title="Save your exercise demos"
            description="Add a YouTube link or upload a clip for each exercise. Then link them in your plan and watch mid-workout."
            action={
              <Button className="h-11 w-full" onClick={() => setEditing('new')}>
                <Plus aria-hidden /> Add your first exercise
              </Button>
            }
          />
        ) : (
          <>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search exercises"
                  aria-label="Search exercises"
                  className="h-10 md:h-11 pl-9 text-base md:text-sm"
                />
              </div>
              {hasShared && (
                <div role="tablist" aria-label="Filter" className="flex gap-1 rounded-xl bg-muted p-1">
                  {FILTERS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      role="tab"
                      aria-selected={filter === f.value}
                      onClick={() => setFilter(f.value)}
                      className={cn(
                        'h-9 flex-1 rounded-lg px-4 text-sm font-medium transition-colors',
                        filter === f.value ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {visible.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">No exercises match.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3 md:gap-4">
                {visible.map((ex) => (
                  <li key={ex.id}>
                    <button
                      type="button"
                      onClick={() => setViewing(ex)}
                      className="group w-full overflow-hidden rounded-2xl border bg-card text-left transition-colors hover:border-foreground/20"
                    >
                      <div className="relative aspect-video overflow-hidden">
                        <Thumb exercise={ex} />
                        {ex.media.length > 0 && (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/20">
                            <PlayCircle className="size-9 text-white drop-shadow-md" aria-hidden />
                          </span>
                        )}
                      </div>
                      <div className="p-3">
                        <p className="line-clamp-2 text-sm font-medium leading-snug">{ex.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          {ex.timesDone > 0 ? (
                            <span className="inline-flex items-center gap-1 font-medium text-primary">
                              <CircleCheck className="size-3.5" aria-hidden /> Done {ex.timesDone}×
                            </span>
                          ) : ex.media.length ? (
                            `${ex.media.length} demo${ex.media.length > 1 ? 's' : ''}`
                          ) : (
                            'No demo'
                          )}
                          {!ex.isOwn && (
                            <Badge variant="secondary" className="h-5 gap-1 px-1.5 text-[10px]">
                              <Users className="size-3" aria-hidden /> Shared
                            </Badge>
                          )}
                          {ex.isOwn && ex.shared && (
                            <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                              Shared by you
                            </Badge>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Container>

      <DetailSheet
        exercise={viewing}
        onOpenChange={(o) => !o && setViewing(null)}
        onEdit={() => {
          setEditing(viewing);
          setViewing(null);
        }}
        onDelete={() => {
          setDeleting(viewing);
          setViewing(null);
        }}
      />
      <ExerciseFormSheet
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        exercise={editing === 'new' ? null : editing}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete "${deleting?.name}"?`}
        description="Plan items linked to it keep their name but lose the demo. Uploaded videos are deleted."
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success('Exercise deleted');
              setDeleting(null);
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
    </>
  );
}
