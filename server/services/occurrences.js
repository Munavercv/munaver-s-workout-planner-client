import { Break } from '../models/Break.js';
import { SessionChange } from '../models/SessionChange.js';

/** One-off changes and breaks that affect any day in [from, to]. */
export async function loadChanges(user, from, to) {
  const inRange = { $gte: from, $lte: to };
  const [changes, breaks] = await Promise.all([
    SessionChange.find({ user: user._id, $or: [{ date: inRange }, { toDate: inRange }] })
      .sort({ _id: 1 })
      .lean(),
    Break.find({ user: user._id, from: { $lte: to }, to: { $gte: from } }).sort({ from: 1 }).lean(),
  ]);
  return { changes, breaks };
}

export const breakOn = (date, { breaks }) => breaks.find((b) => b.from <= date && b.to >= date) ?? null;

/**
 * What is planned on a date once skips, moves and breaks are applied to the weekly
 * schedule. The only place that decides this, so every screen and statistic agrees.
 * Returns `{ session, id, movedFrom, plan, state, change }` per session, where state is:
 *   planned  to be done that day
 *   skipped  skipped on its own, or covered by a break (`change` is null)
 *   moved    moved away to `change.toDate`
 */
export function occurrencesOn(date, sessions, loaded, plan = null) {
  const changeById = new Map(
    loaded.changes.filter((c) => c.date === date).map((c) => [String(c.sessionId), c]),
  );
  const onBreak = !!breakOn(date, loaded);
  const movedIn = loaded.changes
    .filter((c) => c.kind === 'move' && c.toDate === date)
    .map((c) => ({ session: { ...c.snapshot, _id: c._id }, movedFrom: c.date, plan: c.plan }));

  return [
    ...sessions.map((session) => ({ session, movedFrom: null, plan: plan?._id ?? null })),
    ...movedIn,
  ].map((o) => {
    const id = String(o.session._id);
    const change = changeById.get(id) ?? null;
    const state = change?.kind === 'move' ? 'moved' : change || onBreak ? 'skipped' : 'planned';
    return { ...o, id, change, state };
  });
}
