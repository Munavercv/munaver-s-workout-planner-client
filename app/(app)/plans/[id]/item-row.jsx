'use client';

import { useEffect, useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Check, ChevronDown, GripVertical, Pencil, PlayCircle, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { itemSummary } from '@/lib/format';
import { cn } from '@/lib/utils';

const CARDIO = ['running', 'cycling', 'swimming', 'walking', 'hiking'];

/** Which metric fields show in the main row, by session type. The rest live under "More". */
export function primaryFields(sessionType) {
  return CARDIO.includes(String(sessionType).toLowerCase())
    ? ['min', 'distance', 'unit', 'rest']
    : ['sets', 'reps', 'weight', 'min'];
}
const ALL_FIELDS = ['sets', 'reps', 'weight', 'min', 'distance', 'unit', 'rest'];

/**
 * Number input that keeps the raw text while typing ("1." / "") and reports
 * a number (or null) upward. `scale` converts display units (e.g. minutes -> seconds).
 */
function NumInput({ value, onChange, decimal = false, scale = 1, ...props }) {
  const toText = (v) => (v == null ? '' : String(Math.round((v / scale) * 100) / 100));
  const [text, setText] = useState(toText(value));
  useEffect(() => {
    const parsed = text === '' ? null : Number(text) * scale;
    if (parsed !== value && !(Number.isNaN(parsed) && value == null)) setText(toText(value));
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Input
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      value={text}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.');
        if (!/^\d*\.?\d*$/.test(t)) return;
        setText(t);
        if (t === '' || t === '.') return onChange(null);
        const n = Number(t) * scale;
        onChange(decimal ? Math.round(n * 100) / 100 : Math.round(n));
      }}
      {...props}
    />
  );
}

function Field({ label, children }) {
  return (
    <label className="block min-w-0">
      <span className="mb-0.5 block truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

const small = 'h-10 px-2 text-base md:text-sm';

/** True when a row has nothing filled in (safe to drop). */
export const isBlankItem = (i) =>
  !i.name?.trim() && i.sets == null && !i.reps && !i.weight && i.durationSec == null &&
  i.distance == null && i.restSec == null && !i.notes && !i.exercise;

/**
 * One item in a session. Shows as plain data (name + details); tapping it switches
 * that row to inline form fields until "Done".
 */
export function ItemRow({ item, sessionType, exercises, datalistId, editing, onEdit, onDone, onChange, onRemove, onEnter }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item._id });
  const nameRef = useRef(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (editing) nameRef.current?.focus();
    else setMore(false);
  }, [editing]);

  const set = (patch) => onChange({ ...item, ...patch });
  const linked = item.exercise ? exercises.find((e) => e.id === item.exercise) : null;

  // Typing or picking a library exercise name links its demo; any other name unlinks it.
  // (A demo can still be linked explicitly under "More".)
  const onName = (name) => {
    const match = exercises.find((e) => e.name.toLowerCase() === name.trim().toLowerCase());
    set({ name, exercise: match ? match.id : null });
  };

  const primary = primaryFields(sessionType);
  const shown = more ? ALL_FIELDS : primary;

  const fields = {
    sets: (
      <Field key="sets" label="Sets">
        <NumInput value={item.sets} onChange={(v) => set({ sets: v })} placeholder="3" className={small} aria-label="Sets" />
      </Field>
    ),
    reps: (
      <Field key="reps" label="Reps">
        <Input value={item.reps} maxLength={20} onChange={(e) => set({ reps: e.target.value })} placeholder="10" className={small} aria-label="Reps" />
      </Field>
    ),
    weight: (
      <Field key="weight" label="Weight">
        <Input value={item.weight} maxLength={20} onChange={(e) => set({ weight: e.target.value })} placeholder="20kg" className={small} aria-label="Weight" />
      </Field>
    ),
    min: (
      <Field key="min" label="Min">
        <NumInput value={item.durationSec} scale={60} decimal onChange={(v) => set({ durationSec: v == null ? null : Math.round(v) })} placeholder="30" className={small} aria-label="Minutes" />
      </Field>
    ),
    distance: (
      <Field key="distance" label="Dist">
        <NumInput value={item.distance} decimal onChange={(v) => set({ distance: v })} placeholder="5" className={small} aria-label="Distance" />
      </Field>
    ),
    unit: (
      <Field key="unit" label="Unit">
        <select
          value={item.distanceUnit || 'km'}
          onChange={(e) => set({ distanceUnit: e.target.value })}
          aria-label="Distance unit"
          className="h-10 w-full rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
        >
          <option value="km">km</option>
          <option value="mi">mi</option>
          <option value="m">m</option>
        </select>
      </Field>
    ),
    rest: (
      <Field key="rest" label="Rest s">
        <NumInput value={item.restSec} onChange={(v) => set({ restSec: v })} placeholder="60" className={small} aria-label="Rest in seconds" />
      </Field>
    ),
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'bg-card',
        editing ? 'my-1 rounded-xl bg-muted/40 py-2.5 ring-1 ring-primary/30' : 'py-1',
        isDragging && 'relative z-10 rounded-lg shadow-lg',
      )}
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${item.name || 'item'}`}
          className="flex size-10 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing"
        >
          <GripVertical className="size-5" aria-hidden />
        </button>

        {!editing ? (
          // ---- Read view: plain data ----
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${item.name || 'item'}`}
            className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-1.5 text-left hover:bg-muted/60"
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate font-medium">{item.name || 'Untitled item'}</span>
                {linked?.media?.length > 0 && (
                  <PlayCircle className="size-4 shrink-0 text-primary" aria-label="Demo linked" />
                )}
              </span>
              {itemSummary(item) && (
                <span className="block text-sm text-muted-foreground">{itemSummary(item)}</span>
              )}
              {item.notes && <span className="block truncate text-xs text-muted-foreground/80">{item.notes}</span>}
            </span>
            <Pencil className="size-4 shrink-0 text-muted-foreground/60" aria-hidden />
          </button>
        ) : (
        <div className="relative min-w-0 flex-1">
          <Input
            ref={nameRef}
            value={item.name}
            maxLength={100}
            list={datalistId}
            onChange={(e) => onName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onEnter();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onDone();
              }
            }}
            placeholder="Exercise or activity"
            aria-label="Item name"
            enterKeyHint="next"
            className={cn('h-11 text-base font-medium md:text-sm', linked && 'pr-9')}
          />
          {linked?.media?.length > 0 && (
            <PlayCircle className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-primary" aria-label="Demo linked" />
          )}
        </div>
        )}
      </div>

      {editing && (
      <div className="mt-2 px-2 sm:pl-11">
        <div onKeyDown={(e) => e.key === 'Escape' && onDone()}>
        <div className={cn('grid gap-2', shown.length > 4 ? 'grid-cols-4 sm:grid-cols-7' : 'grid-cols-4')}>
          {shown.map((f) => fields[f])}
        </div>

        {more && (
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <Field label="Notes">
              <Input value={item.notes} maxLength={300} onChange={(e) => set({ notes: e.target.value })} placeholder="e.g. slow on the way down" className={small} aria-label="Notes" />
            </Field>
            <Field label="Demo video">
              <select
                value={item.exercise || ''}
                onChange={(e) => set({ exercise: e.target.value || null })}
                aria-label="Linked demo"
                className="h-10 w-full rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
              >
                <option value="">None</option>
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                    {ex.media?.length ? ' ▶' : ''}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        </div>

        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMore((v) => !v)}
            aria-expanded={more}
            className="inline-flex h-9 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {more ? 'Fewer options' : 'More options'}
            <ChevronDown className={cn('size-3.5 transition-transform', more && 'rotate-180')} aria-hidden />
          </button>
          <div className="ml-auto flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onRemove}
              aria-label={`Remove ${item.name || 'item'}`}
              className="size-9 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
            <Button type="button" onClick={onDone} className="h-9 px-4">
              <Check className="size-4" aria-hidden /> Done
            </Button>
          </div>
        </div>
      </div>
      )}
    </li>
  );
}
