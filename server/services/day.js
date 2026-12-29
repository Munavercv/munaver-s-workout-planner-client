import { WorkoutLog } from '../models/WorkoutLog.js';
import { getPlanOn, sessionsForWeekday } from './schedule.js';
import { breakOn, loadChanges, occurrencesOn } from './occurrences.js';
import { exerciseIdsInSessions, exerciseMap } from './exercises.js';
import { todayInTz, weekdayOf, addDays } from '../utils/dates.js';

/** How far back a user may back-fill a missed tick. */
export const BACKFILL_DAYS = 365;

const plain = (obj) => JSON.parse(JSON.stringify(obj));

export function serializeLog(log) {
  if (!log) return null;
  return {
    completed: log.completed,
    completedAt: log.completedAt,
    itemsDone: log.itemsDone.map(String),
    actuals: (log.actuals || []).map((a) => ({
      item: String(a.item),
      sets: a.sets,
      reps: a.reps,
      weight: a.weight,
      durationSec: a.durationSec,
      distance: a.distance,
      distanceUnit: a.distanceUnit,
    })),
    activity: log.activity ?? null,
    notes: log.notes,
    rating: log.rating,
  };
}

/**
 * Whether a log's session should keep its frozen snapshot. Completed sessions
 * and past days keep it, so editing the plan never rewrites history; today's
 * unfinished sessions follow the current plan until they're marked done.
 */
export const isFrozen = (log, today) => log.completed || log.date !== today;

/**
 * Everything needed to render one calendar day for a user:
 * the sessions scheduled at the time (or the frozen snapshot if already logged), log state,
 * and the referenced exercises (with demo media).
 */
export async function getDay(user, date) {
  const today = todayInTz(user.timezone);
  const weekday = weekdayOf(date);
  const [plan, logs, loaded] = await Promise.all([
    getPlanOn(user, date),
    WorkoutLog.find({ user: user._id, date }),
    loadChanges(user, date, date),
  ]);

  const logById = new Map(logs.map((l) => [String(l.sessionId), l]));
  const occurrences = occurrencesOn(date, sessionsForWeekday(plan, weekday), loaded, plan);
  const pause = breakOn(date, loaded);
  const sessions = [];

  for (const { session, id, state, change, movedFrom } of occurrences) {
    // A moved-away session keeps its unfinished log, hidden, so undoing the move restores it.
    const log = state === 'moved' ? null : logById.get(id);
    logById.delete(id);
    const source = log && isFrozen(log, today) ? log.snapshot : session;
    sessions.push({
      ...plain(source),
      _id: id,
      log: serializeLog(log),
      scheduled: true,
      extra: false,
      movedFrom,
      // Doing it anyway beats a skip.
      change:
        state === 'planned' || log?.completed
          ? null
          : { kind: change?.kind ?? 'break', reason: (change ?? pause).reason, toDate: change?.toDate ?? null },
    });
  }
  // Extra workouts, and logged sessions no longer in the plan (plan edited or switched later).
  // Today's unfinished ones follow the plan, so a removed session disappears.
  for (const log of logById.values()) {
    if (!isFrozen(log, today)) continue;
    sessions.push({
      ...plain(log.snapshot),
      _id: String(log.sessionId),
      log: serializeLog(log),
      scheduled: false,
      extra: !!log.extra,
      movedFrom: null,
      change: null,
    });
  }

  const exercises = await exerciseMap(user, exerciseIdsInSessions(sessions));

  return {
    date,
    today,
    weekday,
    isToday: date === today,
    isFuture: date > today,
    editable: date <= today && date >= addDays(today, -BACKFILL_DAYS),
    plan: plan ? { id: String(plan._id), name: plan.name } : null,
    break: pause && { id: String(pause._id), from: pause.from, to: pause.to, reason: pause.reason },
    sessions,
    exercises,
  };
}
