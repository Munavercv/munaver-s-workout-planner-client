'use client';

import { useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Copy, MoreVertical, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NativeSelect } from '@/components/native-select';
import { Sheet, SheetContent } from '@/components/sheet';
import { fieldClass } from '@/components/form-field';
import { sessionTypeIcon, allSessionTypes } from '@/lib/session-types';
import { newId } from '@/lib/ids';
import { useMe, useUpdateMe } from '@/lib/auth';
import { useExercises } from '@/lib/queries';
import { isCardio } from '@/lib/metrics';
import { clearRepeatedName, isBlankItem, isSingleActivity, sessionName } from '@/lib/session-items';
import { ItemRow } from './item-row';

const CUSTOM = '__custom__';

function CustomTypeSheet({ open, onOpenChange, onAdd }) {
  const [value, setValue] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const v = value.trim();
    if (v) {
      onAdd(v);
      setValue('');
    }
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title="New session type" description="Saved to your list for next time." size="sm">
        <form onSubmit={submit} className="space-y-4">
          <Input
            autoFocus
            value={value}
            maxLength={40}
            onChange={(e) => setValue(e.target.value)}
            placeholder="e.g. Climbing, Boxing, Pilates"
            className={fieldClass}
          />
          <Button type="submit" className="h-10 md:h-11 w-full" disabled={!value.trim()}>
            Add type
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

/** A blank inline item row. */
export const blankItem = () => ({
  _id: newId(),
  exercise: null,
  name: '',
  sets: null,
  reps: '',
  weight: '',
  durationSec: null,
  distance: null,
  distanceUnit: 'km',
  restSec: null,
  notes: '',
});

/** Edits one session in place. `onChange(nextSession)`; `onAction('up'|'down'|'duplicate'|'delete')` adds the session menu. */
export function SessionEditor({ session, index, count, onChange, onAction }) {
  const { data: me } = useMe();
  const updateMe = useUpdateMe();
  const { data: exercises = [] } = useExercises();
  // The one row showing form fields. A brand-new session opens its empty first row.
  const [editingId, setEditingId] = useState(() =>
    session.items.length === 1 && isBlankItem(session.items[0]) ? session.items[0]._id : null,
  );
  const [customOpen, setCustomOpen] = useState(false);
  const [showNotes, setShowNotes] = useState(!!session.notes);

  const types = allSessionTypes(me?.customSessionTypes);
  if (session.type && !types.some((t) => t.toLowerCase() === session.type.toLowerCase())) types.push(session.type);
  const Icon = sessionTypeIcon(session.type);
  const cardio = isCardio(session.type);
  const single = isSingleActivity(session);
  const datalistId = `exercise-names-${session._id}`;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const set = (patch) => onChange({ ...session, ...patch });

  const setType = (type) => {
    const items = isCardio(type) && !session.items.length ? [blankItem()] : session.items;
    // Its item needs a name now: open it so the name field shows.
    if (single && !isCardio(type)) setEditingId(items[0]._id);
    onChange(clearRepeatedName({ ...session, type, items }));
  };

  const onDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const from = session.items.findIndex((i) => i._id === active.id);
    const to = session.items.findIndex((i) => i._id === over.id);
    set({ items: arrayMove(session.items, from, to) });
  };

  /** Items without the currently-edited row if it was left empty. */
  const withoutEmptyEditing = (items) =>
    items.filter((i) => !(i._id === editingId && isBlankItem(i)));

  /** Close the open row (or switch to another one); an empty row disappears. */
  const editItem = (id) => {
    const cleaned = withoutEmptyEditing(session.items);
    if (cleaned.length !== session.items.length) onChange(clearRepeatedName({ ...session, items: cleaned }));
    setEditingId(id);
  };

  /** Add a blank row (after `afterId`, or at the end) and open it for editing. */
  const addItem = (afterId) => {
    const item = blankItem();
    // A single activity becomes the first of several parts, so it needs its own name.
    const items = single
      ? [{ ...session.items[0], name: sessionName(session) }]
      : withoutEmptyEditing(session.items);
    const at = afterId ? items.findIndex((i) => i._id === afterId) + 1 : items.length;
    items.splice(at || items.length, 0, item);
    set({ items });
    setEditingId(item._id);
  };
  const updateItem = (next) => set({ items: session.items.map((i) => (i._id === next._id ? next : i)) });
  const removeItem = (id) => {
    onChange(clearRepeatedName({ ...session, items: session.items.filter((i) => i._id !== id) }));
    if (id === editingId) setEditingId(null);
  };

  const addCustomType = (type) => {
    const existing = me?.customSessionTypes || [];
    setType(type);
    setCustomOpen(false);
    if (!allSessionTypes(existing).some((t) => t.toLowerCase() === type.toLowerCase())) {
      updateMe.mutate(
        { customSessionTypes: [...existing, type] },
        { onError: (e) => toast.error(e.message) },
      );
    }
  };

  return (
    <section className="rounded-2xl border bg-card">
      <div className="flex items-center gap-2 border-b p-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="w-36 shrink-0 sm:w-44">
          <NativeSelect
            aria-label="Session type"
            value={session.type}
            onChange={(e) => (e.target.value === CUSTOM ? setCustomOpen(true) : setType(e.target.value))}
          >
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
            <option value={CUSTOM}>+ Custom type…</option>
          </NativeSelect>
        </div>
        {onAction && (
          <div className="ml-auto">
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-10" aria-label="Session actions" />}>
                <MoreVertical className="size-5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem className="h-10" disabled={index === 0} onClick={() => onAction('up')}>
                  <ArrowUp /> Move up
                </DropdownMenuItem>
                <DropdownMenuItem className="h-10" disabled={index === count - 1} onClick={() => onAction('down')}>
                  <ArrowDown /> Move down
                </DropdownMenuItem>
                <DropdownMenuItem className="h-10" onClick={() => onAction('duplicate')}>
                  <Copy /> Duplicate
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="h-10" variant="destructive" onClick={() => onAction('delete')}>
                  <Trash2 /> Delete session
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      <div className="space-y-3 p-3">
        <Input
          aria-label="Session title"
          value={session.title}
          maxLength={100}
          onChange={(e) => set({ title: e.target.value })}
          placeholder={`Title, e.g. ${session.type === 'Running' ? 'Easy 5K' : cardio ? `Morning ${session.type.toLowerCase()}` : 'Upper body'}`}
          className={`${fieldClass} font-medium`}
        />
        {showNotes ? (
          <Textarea
            aria-label="Session notes"
            value={session.notes}
            maxLength={500}
            rows={2}
            onChange={(e) => set({ notes: e.target.value })}
            placeholder="Warm-up, intensity, anything to remember"
            className="text-base md:text-sm"
          />
        ) : (
          <button type="button" onClick={() => setShowNotes(true)} className="text-sm text-muted-foreground hover:text-foreground">
            + Add notes
          </button>
        )}
      </div>

      {session.items.length > 0 && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={session.items.map((i) => i._id)} strategy={verticalListSortingStrategy}>
            <ul className="divide-y border-t px-1">
              {session.items.map((item) => (
                <ItemRow
                  key={item._id}
                  item={item}
                  sessionType={session.type}
                  exercises={exercises}
                  datalistId={datalistId}
                  single={single}
                  editing={item._id === editingId}
                  onEdit={() => editItem(item._id)}
                  onDone={() => editItem(null)}
                  onChange={updateItem}
                  onRemove={() => removeItem(item._id)}
                  onEnter={() => addItem(item._id)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      {/* Library names as suggestions; picking one links its demo video. */}
      <datalist id={datalistId}>
        {exercises.map((ex) => (
          <option key={ex.id} value={ex.name} />
        ))}
      </datalist>

      <div className="border-t p-2">
        <Button variant="ghost" className="h-10 md:h-11 w-full text-primary hover:text-primary" onClick={() => addItem()}>
          <Plus aria-hidden /> {!cardio ? 'Add item' : session.items.length ? 'Add another part' : 'Add time and distance'}
        </Button>
      </div>

      <CustomTypeSheet open={customOpen} onOpenChange={setCustomOpen} onAdd={addCustomType} />
    </section>
  );
}
