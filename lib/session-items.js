/** Naming rules for the items in a session, used while editing and saving. */
import { itemSummary } from './format.js';
import { isCardio, withActual } from './metrics.js';

/** True when a row has nothing filled in (safe to drop). */
export const isBlankItem = (i) =>
  !i.name?.trim() && i.sets == null && !i.reps && !i.weight && i.durationSec == null &&
  i.distance == null && i.restSec == null && !i.notes && !i.exercise;

/** Items with numbers still need a name, except in a single activity (see below). */
export const hasUnnamedItem = (items) => items.some((i) => !i.name?.trim());

export const sessionName = (session) => session.title?.trim() || session.type;

/**
 * A run, ride, swim, walk or hike is usually one effort, so it's named once: by the session.
 * Its only item has no name in the editor, and gets the session's name when saved.
 */
export const isSingleActivity = (session) =>
  isCardio(session.type) && session.items.length === 1 && !session.items[0].name?.trim();

/** True when an item only repeats the session's name, so showing it again adds nothing. */
export const repeatsSessionName = (session, item) =>
  session.items.length === 1 && item.name === sessionName(session);

/** One line for a finished session: "29 min · 5.2 km" for a single item, else "3 of 4 done". */
export function resultSummary({ items, log }) {
  const ticked = items.filter((i) => log.itemsDone.includes(i._id));
  if (items.length === 1 && ticked.length === 1) {
    const actual = log.actuals?.find((a) => a.item === items[0]._id);
    const summary = itemSummary({ ...withActual(items[0], actual), restSec: null });
    if (summary) return summary;
  }
  return items.length ? `${ticked.length} of ${items.length} done` : '';
}

/** Turn a cardio session back into a single activity if its only item has the session's name. */
export function clearRepeatedName(session) {
  const [item] = session.items;
  if (!isCardio(session.type) || !item || !repeatsSessionName(session, item)) return session;
  return { ...session, items: [{ ...item, name: '' }] };
}

/** For editing a saved session. An untitled one takes its only item's name as the title. */
export function toEditable(session) {
  const adopt = isCardio(session.type) && session.items.length === 1 && !session.title && session.items[0].name !== session.type;
  return clearRepeatedName(adopt ? { ...session, title: session.items[0].name } : session);
}

/** Items to save: no empty rows (e.g. left over from pressing Enter), and a single activity named. */
export function itemsToSave(session) {
  const drop = (s) => ({ ...s, items: s.items.filter((i) => !isBlankItem(i)) });
  const cleaned = drop(clearRepeatedName(drop(session)));
  return isSingleActivity(cleaned) ? [{ ...cleaned.items[0], name: sessionName(cleaned) }] : cleaned.items;
}
