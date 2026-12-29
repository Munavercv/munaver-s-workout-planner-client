import { z } from 'zod';
import mongoose from 'mongoose';
import { Break } from '../models/Break.js';
import { SKIP_REASONS, SessionChange } from '../models/SessionChange.js';
import { WorkoutLog } from '../models/WorkoutLog.js';
import { HttpError } from '../http/errors.js';
import { activitySchema, dateStr, objectId } from '../utils/schemas.js';
import { addDays, eachDay, todayInTz, weekdayOf } from '../utils/dates.js';
import { BACKFILL_DAYS, getDay, isFrozen } from '../services/day.js';
import { loadChanges, occurrencesOn } from '../services/occurrences.js';
import { sanitizeExerciseRefs } from '../services/exercises.js';
import { getActivePlan, getPlanOn, sessionsForWeekday } from '../services/schedule.js';
import { sessionSchema } from './plans.controller.js';

const MOVE_DAYS = 7; // how far a session can be moved, and how old a missed one may be
const MAX_BREAK_DAYS = 90;

export const changeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('skip'), reason: z.enum(SKIP_REASONS) }),
  z.object({ kind: z.literal('move'), toDate: dateStr }),
]);

export const breakSchema = z
  .object({ from: dateStr, to: dateStr, reason: z.enum(SKIP_REASONS) })
  .refine((b) => b.from <= b.to, { path: ['to'], message: 'The end must not be before the start' })
  .refine((b) => b.to < addDays(b.from, MAX_BREAK_DAYS), {
    path: ['to'],
    message: `A break can be at most ${MAX_BREAK_DAYS} days`,
  });

export const breakParams = z.object({ id: objectId });
export const extraSchema = sessionSchema.extend({ activity: activitySchema.nullable().optional() });

const mine = (req) => ({ user: req.user._id });

/** Remove a move and what was attached to the session on its new day. */
async function removeMove(req, change) {
  const moved = { ...mine(req), sessionId: change._id };
  if (await WorkoutLog.exists({ ...moved, completed: true })) {
    throw new HttpError(409, 'That session is already done on its new day');
  }
  await Promise.all([
    WorkoutLog.deleteMany({ ...moved, completed: false }),
    SessionChange.deleteMany(moved),
  ]);
  await SessionChange.deleteOne({ _id: change._id });
}

/** Skip one session on one date, or move it to another day. */
export async function putChange(req, res) {
  const { date, sessionId } = req.params;
  const { kind, reason, toDate } = req.body;
  const today = todayInTz(req.user.timezone);
  if (date < addDays(today, -BACKFILL_DAYS)) throw new HttpError(400, 'That day is too far back');

  const [plan, loaded, log] = await Promise.all([
    getPlanOn(req.user, date),
    loadChanges(req.user, date, date),
    WorkoutLog.findOne({ ...mine(req), date, sessionId }),
  ]);
  const found = occurrencesOn(date, sessionsForWeekday(plan, weekdayOf(date)), loaded, plan).find(
    (o) => o.id === sessionId,
  );
  if (!found) throw new HttpError(404, 'Session not found for that day');
  if (log?.completed) throw new HttpError(409, 'That session is already done');
  if (found.state === 'moved') throw new HttpError(409, 'That session was already moved');

  const key = { ...mine(req), date, sessionId };
  if (kind === 'skip') {
    await SessionChange.updateOne(key, { $set: { kind, reason } }, { upsert: true });
  } else {
    if (date < addDays(today, -MOVE_DAYS)) throw new HttpError(400, 'That session is too old to move');
    if (toDate < today || toDate > addDays(today, MOVE_DAYS)) {
      throw new HttpError(400, `Pick a day from today to ${MOVE_DAYS} days ahead`);
    }
    if (toDate === date) throw new HttpError(400, 'It is already planned for that day');

    if (found.movedFrom === toDate) {
      // Back to where it came from: the same as undoing the move.
      await removeMove(req, await SessionChange.findOne({ ...mine(req), _id: sessionId }));
    } else if (found.movedFrom) {
      // Moved before: point the original move at the new day and take any progress along.
      await SessionChange.updateOne({ ...mine(req), _id: sessionId }, { $set: { toDate } });
      await WorkoutLog.updateOne({ ...key, completed: false }, { $set: { date: toDate } });
      await SessionChange.deleteOne(key); // it may have been skipped on the old day
    } else {
      const source = log && isFrozen(log, today) ? log.snapshot : found.session;
      const snapshot = JSON.parse(JSON.stringify(source));
      await SessionChange.updateOne(
        key,
        { $set: { kind, toDate, snapshot, plan: found.plan, reason: null } },
        { upsert: true },
      );
    }
  }
  res.json({ day: await getDay(req.user, date) });
}

/** Undo a skip or a move. */
export async function deleteChange(req, res) {
  const { date, sessionId } = req.params;
  const change = await SessionChange.findOne({ ...mine(req), date, sessionId });
  if (!change) throw new HttpError(404, 'Not found');
  if (change.kind === 'move') await removeMove(req, change);
  else await change.deleteOne();
  res.json({ day: await getDay(req.user, date) });
}

// ---- Breaks ----

export async function createBreak(req, res) {
  const { from, to, reason } = req.body;
  const today = todayInTz(req.user.timezone);
  if (from < addDays(today, -BACKFILL_DAYS)) throw new HttpError(400, 'That day is too far back');
  if (await Break.exists({ ...mine(req), from: { $lte: to }, to: { $gte: from } })) {
    throw new HttpError(409, 'You already have a break in those dates');
  }
  const created = await Break.create({ ...mine(req), from, to, reason });
  res.status(201).json({ break: { id: created.id, from, to, reason } });
}

/** "I'm back": sessions are planned again from today. */
export async function endBreak(req, res) {
  const today = todayInTz(req.user.timezone);
  const current = await Break.findOne({ ...mine(req), _id: req.params.id });
  if (!current) throw new HttpError(404, 'Not found');
  if (current.from >= today) {
    await current.deleteOne();
  } else if (current.to >= today) {
    current.to = addDays(today, -1);
    await current.save();
  }
  res.status(204).end();
}

export async function deleteBreak(req, res) {
  const result = await Break.deleteOne({ ...mine(req), _id: req.params.id });
  if (!result.deletedCount) throw new HttpError(404, 'Not found');
  res.status(204).end();
}

// ---- Extra workouts ----

/** Log a workout that wasn't planned. It is saved as done. */
export async function createExtra(req, res) {
  const { date } = req.params;
  const today = todayInTz(req.user.timezone);
  if (date > today) throw new HttpError(400, "You can't log a future day");
  if (date < addDays(today, -BACKFILL_DAYS)) throw new HttpError(400, 'That day is too far back');

  const [{ sessions }] = await sanitizeExerciseRefs(req.user, [{ sessions: [req.body] }]);
  const { type, title = '', notes = '', items } = sessions[0];
  const newId = () => String(new mongoose.Types.ObjectId());
  const sessionId = newId();
  const snapshot = { _id: sessionId, type, title, notes, items: items.map((i) => ({ ...i, _id: newId() })) };
  await WorkoutLog.create({
    ...mine(req),
    date,
    sessionId,
    snapshot,
    extra: true,
    completed: true,
    completedAt: new Date(),
    itemsDone: snapshot.items.map((i) => i._id),
    activity: req.body.activity ?? null,
  });
  res.status(201).json({ day: await getDay(req.user, date) });
}

/** Only extra workouts can be deleted; planned sessions are un-ticked instead. */
export async function deleteExtra(req, res) {
  const { date, sessionId } = req.params;
  const result = await WorkoutLog.deleteOne({ ...mine(req), date, sessionId, extra: true });
  if (!result.deletedCount) throw new HttpError(404, 'Not found');
  res.json({ day: await getDay(req.user, date) });
}

// ---- Next up ----

/** The next day within a week that has something to do, or null. */
export async function upcoming(req, res) {
  const today = todayInTz(req.user.timezone);
  const [from, to] = [addDays(today, 1), addDays(today, 7)];
  const [plan, loaded] = await Promise.all([getActivePlan(req.user), loadChanges(req.user, from, to)]);
  for (const date of eachDay(from, to)) {
    const sessions = occurrencesOn(date, sessionsForWeekday(plan, weekdayOf(date)), loaded, plan)
      .filter((o) => o.state === 'planned')
      .map((o) => o.session);
    if (sessions.length) return res.json({ next: { date, sessions } });
  }
  return res.json({ next: null });
}
