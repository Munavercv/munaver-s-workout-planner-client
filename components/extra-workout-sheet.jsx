'use client';

import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ActivityImport } from '@/components/activity-import';
import { useCelebrate } from '@/components/celebration';
import { Sheet, SheetContent } from '@/components/sheet';
import { SessionEditor, blankItem } from '@/components/session-editor';
import { useDayMutations } from '@/lib/queries';
import { newId } from '@/lib/ids';
import { activityItem, withActivity } from '@/lib/metrics';
import { hasUnnamedItem, isBlankItem, itemsToSave } from '@/lib/session-items';

function ExtraWorkoutSheet({ date, onClose }) {
  const { addExtra } = useDayMutations();
  const celebrate = useCelebrate();
  const [session, setSession] = useState(() => ({ _id: newId(), type: 'Strength', title: '', notes: '', items: [] }));

  const [activity, setActivity] = useState(null);
  const [filled, setFilled] = useState(null); // { before, after }: the session an import changed
  // The editor reads its session once for things like the open row, so remount it on import.
  const [editorKey, setEditorKey] = useState(0);

  const importActivity = (next) => {
    const before = session === filled?.after ? filled.before : session; // replacing an earlier import
    const title = before.title || next.name || '';
    let after;
    if (before.items.some((i) => !isBlankItem(i))) {
      const target = activityItem(before.items, before.type);
      after = { ...before, title, items: before.items.map((i) => (i === target ? withActivity(i, next) : i)) };
    } else {
      // Without a known sport the type stays as it was, and then the item may need a name.
      const name = next.sport ? '' : title || 'Activity';
      after = { ...before, type: next.sport || before.type, title, items: [withActivity({ ...blankItem(), name }, next)] };
    }
    setActivity(next);
    setSession(after);
    setFilled({ before, after });
    setEditorKey((k) => k + 1);
  };
  const removeActivity = () => {
    setActivity(null);
    // Take the imported details back out, unless they were edited since.
    if (session === filled?.after) {
      setSession(filled.before);
      setEditorKey((k) => k + 1);
    }
    setFilled(null);
  };

  const save = () => {
    const items = itemsToSave(session);
    if (hasUnnamedItem(items)) return toast.error('An item has numbers but no name. Give it a name or remove it.');
    addExtra.mutate(
      { date, type: session.type, title: session.title, notes: session.notes, items, activity },
      {
        onSuccess: () => {
          onClose();
          celebrate({ extra: true });
        },
        onError: (e) => toast.error(e.message || 'Could not save'),
      },
    );
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        title="Log extra workout"
        description="Something you did that wasn't planned. Adding exercises is optional."
        size="lg"
        footer={
          <Button className="h-11 md:h-12 w-full text-base" disabled={addExtra.isPending} onClick={save}>
            <Check className="size-5" aria-hidden /> Save workout
          </Button>
        }
      >
        <ActivityImport
          activity={activity}
          date={date}
          sessionType={session.type}
          miles={session.items.some((i) => i.distanceUnit === 'mi')}
          note={activity && !activity.sport ? "The file doesn't say which sport this was, so check the type below." : null}
          onImport={importActivity}
          onChange={setActivity}
          onRemove={removeActivity}
          className="mb-4"
        />
        <SessionEditor key={editorKey} session={session} onChange={setSession} />
      </SheetContent>
    </Sheet>
  );
}

/** Button that opens the form for logging an unplanned workout on `date`. */
export function LogExtraButton({ date }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" className="h-12 w-full text-base" onClick={() => setOpen(true)}>
        <Plus className="size-5" aria-hidden /> Log extra workout
      </Button>
      {open && <ExtraWorkoutSheet date={date} onClose={() => setOpen(false)} />}
    </>
  );
}
