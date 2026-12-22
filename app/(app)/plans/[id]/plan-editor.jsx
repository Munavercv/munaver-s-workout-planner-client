'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, ClipboardCopy, Eraser, Loader2, MoreVertical, Plus, Power, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Container } from '@/components/container';
import { Sheet, SheetContent } from '@/components/sheet';
import { EmptyState } from '@/components/empty-state';
import { SessionTypeBadge } from '@/components/session-type-badge';
import { useMe } from '@/lib/auth';
import { useActivatePlan, usePlan, useSavePlan } from '@/lib/queries';
import { WEEKDAYS, WEEKDAYS_SHORT, WEEK_ORDER } from '@/lib/format';
import { newId } from '@/lib/ids';
import { cn } from '@/lib/utils';
import { SessionEditor, blankItem } from './session-editor';
import { isBlankItem } from './item-row';
import { CopyDaySheet } from './copy-day-sheet';

const ITEM_FIELDS = ['_id', 'exercise', 'name', 'sets', 'reps', 'weight', 'durationSec', 'distance', 'distanceUnit', 'restSec', 'notes'];
const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k] ?? null]));

/** Server plan -> editable draft (7 days indexed by weekday, only fields we edit). */
function toDraft(plan) {
  const days = [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
    const day = plan.days.find((d) => d.weekday === weekday);
    return {
      weekday,
      sessions: (day?.sessions || []).map((s) => ({
        _id: s._id,
        type: s.type,
        title: s.title || '',
        notes: s.notes || '',
        items: (s.items || []).map((i) => ({
          ...pick(i, ITEM_FIELDS),
          reps: i.reps || '',
          weight: i.weight || '',
          notes: i.notes || '',
          distanceUnit: i.distanceUnit || 'km',
        })),
      })),
    };
  });
  return { name: plan.name, description: plan.description || '', isTemplate: !!plan.isTemplate, days };
}

// Unsaved edits are kept on this device, so leaving the page any way (back gesture,
// closed tab, crash) never loses them. Tied to the plan version they were based on.
const draftKey = (id) => `planner:plan-draft:${id}`;
function readStoredDraft(id) {
  try {
    return JSON.parse(localStorage.getItem(draftKey(id)));
  } catch {
    return null;
  }
}
function writeStoredDraft(id, value) {
  try {
    if (value) localStorage.setItem(draftKey(id), JSON.stringify(value));
    else localStorage.removeItem(draftKey(id));
  } catch {
    // storage full or blocked: the leave prompt still protects in-app navigation
  }
}

/** Deep copy of sessions with fresh ids (copy day / duplicate session). */
const cloneSession = (s) => ({ ...s, _id: newId(), items: s.items.map((i) => ({ ...i, _id: newId() })) });

const todayWeekday = () => new Date().getDay();

export function PlanEditor({ id }) {
  const { data: plan, isLoading, error } = usePlan(id);
  const { data: me } = useMe();
  const save = useSavePlan(id);
  const activate = useActivatePlan();

  const router = useRouter();
  const [draft, setDraft] = useState(null);
  const [baseline, setBaseline] = useState('');
  const [version, setVersion] = useState(null); // updatedAt of the plan the draft is based on
  const [weekday, setWeekday] = useState(todayWeekday);
  const [copyOpen, setCopyOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [leaveTo, setLeaveTo] = useState(null); // href the user tried to open with unsaved changes

  // Initialise once per loaded plan, restoring unsaved edits kept on this device.
  useEffect(() => {
    if (plan && (!draft || plan.id !== id)) {
      const d = toDraft(plan);
      const base = JSON.stringify(d);
      const stored = readStoredDraft(id);
      if (stored?.version === plan.updatedAt && JSON.stringify(stored.draft) !== base) {
        setDraft(stored.draft);
        toast('Restored your unsaved changes', {
          action: { label: 'Discard', onClick: () => setDraft(JSON.parse(base)) },
        });
      } else {
        if (stored) writeStoredDraft(id, null); // based on an older version of the plan
        setDraft(d);
      }
      setBaseline(base);
      setVersion(plan.updatedAt);
    }
  }, [plan]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = useMemo(() => draft && JSON.stringify(draft) !== baseline, [draft, baseline]);

  // Keep unsaved edits on this device until they're saved or discarded.
  useEffect(() => {
    if (!draft || !version) return;
    writeStoredDraft(id, dirty ? { version, draft } : null);
  }, [draft, dirty, version, id]);

  // Warn before closing the tab, and ask before following an in-app link.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      // Capture phase on document runs before Next's <Link> handler, so this stops the navigation.
      e.preventDefault();
      e.stopPropagation();
      setLeaveTo(url.pathname + url.search);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);

  if (isLoading || (!draft && !error)) {
    return (
      <Container size="wide" className="space-y-4 py-6">
        <Skeleton className="h-10 w-60" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </Container>
    );
  }
  if (error) {
    return (
      <Container className="py-6">
        <EmptyState
          title={error.status === 404 ? 'Plan not found' : 'Could not load plan'}
          description={error.message}
          action={<Button className="h-11 w-full" nativeButton={false} render={<Link href="/plans" />}>Back to plans</Button>}
        />
      </Container>
    );
  }

  const day = draft.days[weekday];
  const setDay = (wd, sessions) =>
    setDraft((d) => ({ ...d, days: d.days.map((x) => (x.weekday === wd ? { ...x, sessions } : x)) }));

  const addSession = () => {
    const prevType = day.sessions.at(-1)?.type;
    setDay(weekday, [
      ...day.sessions,
      { _id: newId(), type: prevType || 'Strength', title: '', notes: '', items: [blankItem()] },
    ]);
  };

  const sessionAction = (index, action) => {
    const list = [...day.sessions];
    if (action === 'up' && index > 0) [list[index - 1], list[index]] = [list[index], list[index - 1]];
    if (action === 'down' && index < list.length - 1) [list[index + 1], list[index]] = [list[index], list[index + 1]];
    if (action === 'duplicate') list.splice(index + 1, 0, cloneSession(list[index]));
    if (action === 'delete') list.splice(index, 1);
    setDay(weekday, list);
  };

  const copyDay = (targets) => {
    setDraft((d) => ({
      ...d,
      days: d.days.map((x) => (targets.includes(x.weekday) ? { ...x, sessions: day.sessions.map(cloneSession) } : x)),
    }));
    setCopyOpen(false);
    toast.success(`Copied to ${targets.length} day${targets.length > 1 ? 's' : ''}. Remember to save.`);
  };

  /** Save; `then` runs after a successful save (e.g. continue to the page the user picked). */
  const onSave = (then) => {
    if (!draft.name.trim()) {
      setShowDetails(true);
      return toast.error('Plan name is required');
    }
    // Drop completely empty rows (e.g. left over from pressing Enter); require names on the rest.
    const days = draft.days.map((d) => ({
      ...d,
      sessions: d.sessions.map((s) => ({ ...s, items: s.items.filter((i) => !isBlankItem(i)) })),
    }));
    const unnamed = days.flatMap((d) => d.sessions.flatMap((s) => s.items)).some((i) => !i.name?.trim());
    if (unnamed) return toast.error('An item has numbers but no name. Give it a name or remove it.');

    const body = {
      name: draft.name.trim(),
      description: draft.description.trim(),
      days,
      ...(me?.role === 'admin' ? { isTemplate: draft.isTemplate } : {}),
    };
    save.mutate(body, {
      onSuccess: ({ plan: saved }) => {
        const d = toDraft(saved);
        setDraft(d);
        setBaseline(JSON.stringify(d));
        setVersion(saved.updatedAt);
        writeStoredDraft(id, null);
        toast.success('Plan saved');
        if (typeof then === 'function') then();
      },
      onError: (e) => toast.error(e.details?.[0] ? `${e.message}: ${e.details[0].message}` : e.message),
    });
  };

  const saveButton = (
    <Button onClick={() => onSave()} disabled={!dirty || save.isPending} className="h-11 px-5">
      {save.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
      Save
    </Button>
  );

  return (
    <>
      {/* Header */}
      <header
        className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <Container size="wide" className="flex h-14 items-center gap-2 md:h-16">
          <Button variant="ghost" size="icon" className="-ml-2 size-10" aria-label="Back to plans" nativeButton={false} render={<Link href="/plans" />}>
            <ArrowLeft className="size-5" />
          </Button>
          <button type="button" onClick={() => setShowDetails((v) => !v)} className="min-w-0 flex-1 text-left">
            <span className="flex items-center gap-2">
              <span className="truncate text-lg font-semibold md:text-xl">{draft.name || 'Untitled plan'}</span>
              {plan.isActive && <Badge className="shrink-0">Active</Badge>}
            </span>
            <span className="block text-xs text-muted-foreground">{dirty ? 'Unsaved changes' : 'Tap to edit name & details'}</span>
          </button>
          <div className="hidden md:block">{saveButton}</div>
        </Container>
      </header>

      <Container as="main" size="wide" className="pt-4 pb-32 md:pb-10">
        {(showDetails || !draft.name) && (
          <section className="mb-5 space-y-3 rounded-2xl border p-4">
            <Input
              aria-label="Plan name"
              value={draft.name}
              maxLength={80}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="Plan name"
              className="h-11 text-base font-medium"
            />
            <Textarea
              aria-label="Plan description"
              value={draft.description}
              maxLength={300}
              rows={2}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="Description (optional)"
              className="text-base md:text-sm"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              {me?.role === 'admin' ? (
                <label className="flex items-center gap-3 text-sm">
                  <Switch checked={draft.isTemplate} onCheckedChange={(v) => setDraft({ ...draft, isTemplate: v })} />
                  Offer as a template to all users
                </label>
              ) : (
                <span />
              )}
              {!plan.isActive && (
                <Button
                  variant="outline"
                  className="h-10"
                  disabled={activate.isPending}
                  onClick={() =>
                    activate.mutate(id, {
                      onSuccess: () => toast.success('This plan is now active'),
                      onError: (e) => toast.error(e.message),
                    })
                  }
                >
                  <Power aria-hidden /> Set as active plan
                </Button>
              )}
            </div>
          </section>
        )}

        <div className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-6">
          {/* Day picker: 7-day strip on phones/tablets, list beside the editor on wide screens */}
          <nav aria-label="Weekdays" className="mb-4 lg:mb-0">
            <ol className="grid grid-cols-7 gap-1 lg:sticky lg:top-20 lg:flex lg:flex-col lg:gap-1">
              {WEEK_ORDER.map((wd) => {
                const sessions = draft.days[wd].sessions;
                const active = wd === weekday;
                return (
                  <li key={wd}>
                    <button
                      type="button"
                      onClick={() => setWeekday(wd)}
                      aria-current={active ? 'true' : undefined}
                      className={cn(
                        'flex w-full min-w-0 flex-col items-center justify-center gap-0 rounded-xl py-2 transition-colors lg:flex-row lg:justify-between lg:gap-2 lg:px-3 lg:py-2.5 lg:text-left',
                        active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                      )}
                    >
                      <span className="shrink-0 text-xs font-semibold lg:text-sm">
                        <span className="lg:hidden">{WEEKDAYS_SHORT[wd]}</span>
                        <span className="hidden lg:inline">{WEEKDAYS[wd]}</span>
                      </span>
                      <span
                        className={cn(
                          'mt-1 min-w-0 text-[11px] lg:mt-0 lg:truncate lg:text-xs',
                          active ? 'text-primary-foreground/80' : 'text-muted-foreground',
                        )}
                      >
                        {sessions.length ? (
                          <>
                            <span className="lg:hidden">{sessions.length}</span>
                            <span className="hidden lg:inline">
                              {sessions.map((s) => s.title || s.type).join(', ')}
                            </span>
                          </>
                        ) : (
                          'Rest'
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          {/* Day editor */}
          <section aria-label={WEEKDAYS[weekday]}>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">{WEEKDAYS[weekday]}</h2>
                <div className="mt-1 flex flex-wrap gap-1">
                  {day.sessions.length ? (
                    day.sessions.map((s) => <SessionTypeBadge key={s._id} type={s.type} />)
                  ) : (
                    <span className="text-sm text-muted-foreground">Rest day</span>
                  )}
                </div>
              </div>
              {day.sessions.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-10" aria-label="Day actions" />}>
                    <MoreVertical className="size-5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem className="h-10" onClick={() => setCopyOpen(true)}>
                      <ClipboardCopy /> Copy to other days…
                    </DropdownMenuItem>
                    <DropdownMenuItem className="h-10" variant="destructive" onClick={() => setDay(weekday, [])}>
                      <Eraser /> Make rest day
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            <div className="space-y-4">
              {day.sessions.map((s, i) => (
                <SessionEditor
                  key={s._id}
                  session={s}
                  index={i}
                  count={day.sessions.length}
                  onChange={(next) => setDay(weekday, day.sessions.map((x) => (x._id === s._id ? next : x)))}
                  onAction={(action) => sessionAction(i, action)}
                />
              ))}
              <Button variant="outline" className="h-12 w-full border-dashed" onClick={addSession} disabled={day.sessions.length >= 10}>
                <Plus aria-hidden /> Add session
              </Button>
            </div>
          </section>
        </div>
      </Container>

      {/* Phone: sticky save bar above the tab bar */}
      {dirty && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t bg-background/95 px-4 py-3 backdrop-blur md:hidden">
          <div className="mx-auto flex max-w-md items-center gap-3">
            <span className="flex-1 text-sm text-muted-foreground">Unsaved changes</span>
            {saveButton}
          </div>
        </div>
      )}

      <CopyDaySheet open={copyOpen} onOpenChange={setCopyOpen} fromWeekday={weekday} days={draft.days} onCopy={copyDay} />

      {/* Leaving with unsaved changes */}
      <Sheet open={!!leaveTo} onOpenChange={(o) => !o && setLeaveTo(null)}>
        <SheetContent
          title="Save your changes?"
          description="You have unsaved changes to this plan."
          size="sm"
          footer={
            <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
              <Button variant="outline" className="h-11 md:px-4" onClick={() => setLeaveTo(null)}>
                Keep editing
              </Button>
              <Button
                variant="destructive"
                className="h-11 md:px-4"
                onClick={() => {
                  const href = leaveTo;
                  writeStoredDraft(id, null);
                  setDraft(JSON.parse(baseline)); // clean, so the guard lets this navigation through
                  setLeaveTo(null);
                  router.push(href);
                }}
              >
                Discard
              </Button>
              <Button
                className="h-11 md:px-4"
                disabled={save.isPending}
                onClick={() => {
                  const href = leaveTo;
                  setLeaveTo(null);
                  onSave(() => router.push(href));
                }}
              >
                {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
                Save and leave
              </Button>
            </div>
          }
        />
      </Sheet>
    </>
  );
}
