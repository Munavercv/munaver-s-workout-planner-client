import mongoose from 'mongoose';
import { Exercise } from '../models/Exercise.js';
import { WorkoutLog } from '../models/WorkoutLog.js';

/** Exercises a user can read: their own plus admin-shared ones. */
export const readableExerciseFilter = (user) => ({
  $or: [{ owner: user._id }, { shared: true }],
});

/** Public shape of an exercise for a given viewer. */
export function serializeExercise(ex, user) {
  const json = typeof ex.toJSON === 'function' ? ex.toJSON() : { ...ex, id: String(ex._id) };
  return { ...json, isOwn: String(ex.owner) === String(user._id) };
}

/** Load readable exercises by id -> { [id]: exercise } (missing/forbidden ids are skipped). */
export async function exerciseMap(user, ids) {
  const unique = [...new Set(ids.filter(Boolean).map(String))].filter((id) =>
    mongoose.isValidObjectId(id),
  );
  if (!unique.length) return {};
  const list = await Exercise.find({ _id: { $in: unique }, ...readableExerciseFilter(user) });
  return Object.fromEntries(list.map((ex) => [ex.id, serializeExercise(ex, user)]));
}

/** How many finished workouts each exercise was ticked in: Map of exercise id -> count. */
export async function timesDone(user) {
  const rows = await WorkoutLog.aggregate([
    { $match: { user: user._id, completed: true, 'snapshot.items': { $elemMatch: { exercise: { $ne: null } } } } },
    {
      $project: {
        items: '$snapshot.items',
        done: { $map: { input: '$itemsDone', as: 'id', in: { $toString: '$$id' } } },
      },
    },
    { $unwind: '$items' },
    { $match: { 'items.exercise': { $ne: null }, $expr: { $in: [{ $toString: '$items._id' }, '$done'] } } },
    // Twice in one workout still counts once.
    { $group: { _id: { log: '$_id', exercise: { $toString: '$items.exercise' } } } },
    { $group: { _id: '$_id.exercise', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id, r.count]));
}

/** All exercise ids referenced by a list of sessions. */
export const exerciseIdsInSessions = (sessions) =>
  sessions.flatMap((s) => (s.items || []).map((i) => i.exercise)).filter(Boolean);

/**
 * Drop exercise references the user can't read (e.g. someone else's private exercise).
 * Mutates and returns `days`.
 */
export async function sanitizeExerciseRefs(user, days) {
  const ids = exerciseIdsInSessions(days.flatMap((d) => d.sessions || []));
  const readable = await exerciseMap(user, ids);
  for (const day of days) {
    for (const session of day.sessions || []) {
      for (const item of session.items || []) {
        if (item.exercise && !readable[String(item.exercise)]) item.exercise = null;
      }
    }
  }
  return days;
}
