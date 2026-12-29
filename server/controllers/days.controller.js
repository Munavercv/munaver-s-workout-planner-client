import { z } from 'zod';
import mongoose from 'mongoose';
import { WorkoutLog } from '../models/WorkoutLog.js';
import { HttpError } from '../http/errors.js';
import { activitySchema, dateStr } from '../utils/schemas.js';
import { addDays, todayInTz, weekdayOf } from '../utils/dates.js';
import { BACKFILL_DAYS, getDay, isFrozen } from '../services/day.js';
import { getPlanOn, sessionsForWeekday } from '../services/schedule.js';
import { loadChanges, occurrencesOn } from '../services/occurrences.js';
import { computeStats, daySummaries } from '../services/history.js';
import { workoutsBetween } from '../services/analytics.js';

export const dateParams = z.object({ date: dateStr });
export const logParams = z.object({
  date: dateStr,
  sessionId: z.string().refine(mongoose.isValidObjectId, 'Invalid id'),
});

const nullableNum = (max, int = true) =>
  (int ? z.number().int() : z.number()).min(0).max(max).nullable().optional();

const actualSchema = z.object({
  item: z.string().refine(mongoose.isValidObjectId, 'Invalid id'),
  sets: nullableNum(100),
  reps: z.string().trim().max(20).optional(),
  weight: z.string().trim().max(20).optional(),
  durationSec: nullableNum(86400),
  distance: nullableNum(1000, false),
  distanceUnit: z.enum(['km', 'mi', 'm']).optional(),
});

export const updateLogSchema = z
  .object({
    completed: z.boolean(),
    itemsDone: z.array(z.string().refine(mongoose.isValidObjectId)).max(100),
    actuals: z.array(actualSchema).max(100),
    activity: activitySchema.nullable(), // null removes it
    notes: z.string().trim().max(1000),
    rating: z.number().int().min(1).max(5).nullable(),
  })
  .partial();

export const historyQuery = z
  .object({ from: dateStr, to: dateStr })
  .refine((q) => q.from <= q.to, 'from must be before to')
  .refine((q) => q.to <= addDays(q.from, 400), 'Range too large (max ~13 months)');

export async function today(req, res) {
  res.json({ day: await getDay(req.user, todayInTz(req.user.timezone)) });
}

export async function day(req, res) {
  res.json({ day: await getDay(req.user, req.params.date) });
}

/** Tick / untick a session, record items done, notes and rating. */
export async function updateLog(req, res) {
  const { date, sessionId } = req.params;
  const today = todayInTz(req.user.timezone);
  if (date > today) throw new HttpError(400, "You can't log a future day");
  if (date < addDays(today, -BACKFILL_DAYS)) throw new HttpError(400, 'That day is too far back');

  let log = await WorkoutLog.findOne({ user: req.user._id, date, sessionId });
  if (log?.extra && req.body.completed === false) {
    throw new HttpError(400, 'Delete an extra workout instead');
  }
  if (!log?.completed) {
    const [plan, loaded] = await Promise.all([getPlanOn(req.user, date), loadChanges(req.user, date, date)]);
    const planned = occurrencesOn(date, sessionsForWeekday(plan, weekdayOf(date)), loaded, plan);
    const found = planned.find((o) => o.id === sessionId);
    if (found?.state === 'moved') throw new HttpError(409, 'That session was moved to another day');

    // New log, or today's unfinished one: (re)take the snapshot from that day's plan,
    // so completing it records the version of the session the user actually sees.
    const retake = !log || !isFrozen(log, today);
    if (retake && !found) throw new HttpError(404, 'Session not found for that day');
    const snapshot = retake && JSON.parse(JSON.stringify(found.session));
    if (retake && log) {
      log.snapshot = snapshot;
      log.plan = found.plan;
      const current = new Set((snapshot.items || []).map((i) => String(i._id)));
      log.itemsDone = log.itemsDone.filter((id) => current.has(String(id)));
      log.actuals = log.actuals.filter((a) => current.has(String(a.item)));
    } else if (retake) {
      log = new WorkoutLog({ user: req.user._id, date, sessionId, plan: found.plan, snapshot });
    }
  }

  const { completed, itemsDone, actuals, activity, notes, rating } = req.body;
  const validItems = new Set((log.snapshot.items || []).map((i) => String(i._id)));
  if (itemsDone !== undefined) {
    log.itemsDone = [...new Set(itemsDone)].filter((id) => validItems.has(id));
  }
  if (actuals !== undefined) {
    // One result per known item; unknown ids are ignored, later entries win.
    const byItem = new Map();
    for (const a of actuals) if (validItems.has(a.item)) byItem.set(a.item, a);
    log.actuals = [...byItem.values()];
  }
  if (activity !== undefined) log.activity = activity;
  if (notes !== undefined) log.notes = notes;
  if (rating !== undefined) log.rating = rating;
  if (completed !== undefined && completed !== log.completed) {
    log.completed = completed;
    log.completedAt = completed ? new Date() : null;
  }
  await log.save();

  res.json({ day: await getDay(req.user, date) });
}

export async function history(req, res) {
  const { from, to } = req.validatedQuery;
  res.json({ days: await daySummaries(req.user, from, to) });
}

export async function analytics(req, res) {
  const { from, to } = req.validatedQuery;
  res.json(await workoutsBetween(req.user, from, to));
}

export async function stats(req, res) {
  res.json({ stats: await computeStats(req.user) });
}
