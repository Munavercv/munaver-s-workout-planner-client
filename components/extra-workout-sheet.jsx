'use client';

import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useCelebrate } from '@/components/celebration';
import { Sheet, SheetContent } from '@/components/sheet';
import { SessionEditor } from '@/components/session-editor';
import { useDayMutations } from '@/lib/queries';
import { newId } from '@/lib/ids';
import { hasUnnamedItem, itemsToSave } from '@/lib/session-items';

function ExtraWorkoutSheet({ date, onClose }) {
  const { addExtra } = useDayMutations();
  const celebrate = useCelebrate();
  const [session, setSession] = useState(() => ({ _id: newId(), type: 'Strength', title: '', notes: '', items: [] }));

  const save = () => {
    const items = itemsToSave(session);
    if (hasUnnamedItem(items)) return toast.error('An item has numbers but no name. Give it a name or remove it.');
    addExtra.mutate(
      { date, type: session.type, title: session.title, notes: session.notes, items },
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
        <SessionEditor session={session} onChange={setSession} />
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
