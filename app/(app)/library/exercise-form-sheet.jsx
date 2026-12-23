'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Film, Link2, Loader2, Trash2, Upload, MonitorPlay } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Progress } from '@/components/ui/progress';
import { Sheet, SheetContent } from '@/components/sheet';
import { fieldClass } from '@/components/form-field';
import { useMe } from '@/lib/auth';
import { useCreateExercise, useMediaConfig, useUpdateExercise } from '@/lib/queries';
import { parseYouTubeId, youTubeThumb } from '@/lib/youtube';
import { uploadVideo } from '@/lib/upload';

const empty = { name: '', cues: '', description: '', media: [], shared: false };

function MediaRow({ media, onRemove }) {
  const ytId = media.kind === 'youtube' ? parseYouTubeId(media.url) : null;
  const Icon = media.kind === 'youtube' ? MonitorPlay : media.kind === 'video' ? Film : Link2;
  return (
    <li className="flex items-center gap-3 rounded-lg border p-2">
      {ytId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={youTubeThumb(ytId)} alt="" className="h-12 w-20 shrink-0 rounded object-cover" />
      ) : (
        <span className="flex h-12 w-20 shrink-0 items-center justify-center rounded bg-muted">
          <Icon className="size-5 text-muted-foreground" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium capitalize">{media.kind === 'video' ? 'Uploaded video' : media.kind}</span>
        <span className="block truncate text-xs text-muted-foreground">{media.url}</span>
      </span>
      <Button variant="ghost" size="icon" className="size-10" onClick={onRemove} aria-label="Remove media">
        <Trash2 className="size-4" />
      </Button>
    </li>
  );
}

/** Add or edit an exercise with demo videos (YouTube, uploaded clip, or any link). */
export function ExerciseFormSheet({ open, onOpenChange, exercise, onSaved }) {
  const { data: me } = useMe();
  const { data: mediaConfig } = useMediaConfig();
  const create = useCreateExercise();
  const update = useUpdateExercise();
  const fileRef = useRef(null);

  const [form, setForm] = useState(empty);
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState('');
  const [nameError, setNameError] = useState('');
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    if (!open) return;
    setForm(
      exercise
        ? {
            name: exercise.name,
            cues: exercise.cues || '',
            description: exercise.description || '',
            media: exercise.media.map(({ kind, url, publicId, title }) => ({ kind, url, publicId, title })),
            shared: !!exercise.shared,
          }
        : empty,
    );
    setLink('');
    setLinkError('');
    setNameError('');
    setProgress(null);
  }, [open, exercise]);

  /** The link typed in the box as a media entry, or null (sets the error) if it isn't valid. */
  const pendingLink = () => {
    const url = link.trim();
    if (!/^https?:\/\/.+/i.test(url)) {
      setLinkError('Paste a full link starting with https://');
      return null;
    }
    return { kind: parseYouTubeId(url) ? 'youtube' : 'link', url, publicId: null, title: '' };
  };

  const addLink = () => {
    const media = pendingLink();
    if (!media) return;
    setForm((f) => ({ ...f, media: [...f.media, media] }));
    setLink('');
    setLinkError('');
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const maxMb = mediaConfig?.maxUploadMb || 100;
    if (file.size > maxMb * 1024 * 1024) return toast.error(`Video must be under ${maxMb} MB`);
    try {
      setProgress(0);
      const { url, publicId } = await uploadVideo(file, setProgress);
      setForm((f) => ({ ...f, media: [...f.media, { kind: 'video', url, publicId, title: '' }] }));
      toast.success('Video uploaded');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setProgress(null);
    }
  };

  const save = () => {
    if (!form.name.trim()) return setNameError('Name is required');
    // A link pasted but not yet added with "Add" is saved too, rather than silently dropped.
    let media = form.media;
    if (link.trim() && media.length < 5) {
      const pending = pendingLink();
      if (!pending) return;
      media = [...media, pending];
    }
    const body = {
      name: form.name.trim(),
      cues: form.cues.trim(),
      description: form.description.trim(),
      media,
      ...(me?.role === 'admin' ? { shared: form.shared } : {}),
    };
    const opts = {
      onSuccess: (saved) => {
        toast.success(exercise ? 'Exercise saved' : 'Exercise added');
        onOpenChange(false);
        onSaved?.(saved);
      },
      onError: (e) => toast.error(e.details?.[0]?.message || e.message),
    };
    if (exercise) update.mutate({ id: exercise.id, ...body }, opts);
    else create.mutate(body, opts);
  };

  const pending = create.isPending || update.isPending;
  const uploading = progress !== null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={exercise ? 'Edit exercise' : 'New exercise'}
        size="lg"
        footer={
          <Button className="h-10 md:h-11 w-full" onClick={save} disabled={pending || uploading}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            {exercise ? 'Save' : 'Add to library'}
          </Button>
        }
      >
        <div className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="ex-name">Name</Label>
            <Input
              id="ex-name"
              value={form.name}
              maxLength={100}
              placeholder="e.g. Romanian deadlift"
              onChange={(e) => {
                setForm({ ...form, name: e.target.value });
                setNameError('');
              }}
              className={fieldClass}
              aria-invalid={!!nameError}
            />
            {nameError && <p className="text-sm text-destructive">{nameError}</p>}
          </div>

          <div className="space-y-2">
            <Label>Demo videos</Label>
            {form.media.length > 0 && (
              <ul className="space-y-2">
                {form.media.map((m, i) => (
                  <MediaRow
                    key={`${m.url}-${i}`}
                    media={m}
                    onRemove={() => setForm((f) => ({ ...f, media: f.media.filter((_, j) => j !== i) }))}
                  />
                ))}
              </ul>
            )}
            {form.media.length < 5 && (
              <>
                <div className="flex gap-2">
                  <Input
                    value={link}
                    inputMode="url"
                    placeholder="Paste a YouTube or other link"
                    onChange={(e) => {
                      setLink(e.target.value);
                      setLinkError('');
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addLink())}
                    className={fieldClass}
                    aria-label="Video link"
                    aria-invalid={!!linkError}
                  />
                  <Button variant="outline" className="h-10 md:h-11 shrink-0 px-4" onClick={addLink} disabled={!link.trim()}>
                    Add
                  </Button>
                </div>
                {linkError && <p className="text-sm text-destructive">{linkError}</p>}

                {mediaConfig?.uploads ? (
                  <div>
                    <input ref={fileRef} type="file" accept="video/*" className="hidden" onChange={onFile} />
                    {uploading ? (
                      <div className="space-y-2 rounded-lg border p-3">
                        <p className="text-sm">Uploadingâ€¦ {progress}%</p>
                        <Progress value={progress} />
                      </div>
                    ) : (
                      <Button variant="outline" className="h-10 md:h-11 w-full border-dashed" onClick={() => fileRef.current?.click()}>
                        <Upload aria-hidden /> Upload a video
                      </Button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Video uploads aren&apos;t set up on this server. Links work fine.</p>
                )}
              </>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ex-cues">Form cues</Label>
            <Textarea
              id="ex-cues"
              value={form.cues}
              maxLength={1000}
              rows={3}
              placeholder={'One per line, e.g.\nKeep your back flat\nPush hips back'}
              onChange={(e) => setForm({ ...form, cues: e.target.value })}
              className="text-base md:text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ex-desc">Description (optional)</Label>
            <Textarea
              id="ex-desc"
              value={form.description}
              maxLength={1000}
              rows={2}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="text-base md:text-sm"
            />
          </div>

          {me?.role === 'admin' && (
            <label className="flex items-center gap-3 text-sm">
              <Switch checked={form.shared} onCheckedChange={(v) => setForm({ ...form, shared: v })} />
              Share with all users
            </label>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
