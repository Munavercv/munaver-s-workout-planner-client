import { PastSchedule } from '../models/PastSchedule.js';
import { WorkoutLog } from '../models/WorkoutLog.js';
import { activityItem, activityTarget, isCardio } from '../../lib/metrics.js';
import { addDays, dateInTz, todayInTz, weekdayOf } from '../utils/dates.js';
import { BACKFILL_DAYS, isFrozen, serializeLog } from './day.js';
import { trackingStart } from './history.js';
import { loadChanges, occurrencesOn } from './occurrences.js';
import { getActivePlan, sessionsForWeekday } from './schedule.js';

const SAME_START_MS = 2 * 60 * 1000;
const plain = (obj) => JSON.parse(JSON.stringify(obj));

/** How far an activity is from what a session asked for: 0 = spot on. */
function distanceFromTarget(activity, session) {
  const item = activityItem(session.items ?? [], session.type);
  const target = item ? activityTarget(item) : {};
  for (const key of ['distanceM', 'movingSec']) {
    if (activity[key] && target[key]) return Math.abs(Math.log(activity[key] / target[key]));
  }
  return Infinity;
}

/** Pair activities with sessions of the same sport, closest to target first, each used once. */
function pair(activities, sessions) {
  const cardio = sessions.filter((s) => isCardio(s.type));
  const fits = (a, s) =>
    a.sport ? a.sport.toLowerCase() === s.type.toLowerCase() : cardio.length === 1 && s === cardio[0];
  const pairs = activities
    .flatMap((a) => sessions.filter((s) => fits(a, s)).map((s) => ({ a, s, off: distanceFromTarget(a, s) })))
    .sort((x, y) => (x.off === y.off ? 0 : x.off - y.off));
  const matched = new Map();
  const used = new Set();
  for (const { a, s } of pairs) {
    if (matched.has(a) || used.has(s)) continue;
    matched.set(a, s);
    used.add(s);
  }
  return matched;
}

/**
 * Suggest what to do with each imported activity. Changes nothing. Statuses:
 *   planned    matches an unfinished planned session (`sessionId`)
 *   stats      matches a finished session that has no imported activity (`sessionId`)
 *   extra      no match: an extra workout
 *   duplicate  already imported
 *   undated | tooOld | future
 * `sessions` has, per date, every session an activity could be saved to.
 */
export async function previewImport(user, activities) {
  const today = todayInTz(user.timezone);
  const earliest = addDays(today, -BACKFILL_DAYS);
  const results = new Map(); // activity -> { status, date, sessionId }
  const byDate = new Map();
  for (const a of activities) {
    const date = a.date ?? (a.startedAt ? dateInTz(a.startedAt, user.timezone) : null);
    const status = !date ? 'undated' : date > today ? 'future' : date < earliest ? 'tooOld' : 'extra';
    results.set(a, { key: a.key, date, status, sessionId: null });
    if (status === 'extra') byDate.set(date, [...(byDate.get(date) ?? []), a]);
  }

  const sessions = {};
  if (byDate.size) {
    const dates = [...byDate.keys()].sort();
    const [from, to] = [dates[0], dates.at(-1)];
    const starts = [...byDate.values()].flat().filter((a) => a.startedAt).map((a) => Date.parse(a.startedAt));
    const around = starts.reduce(([lo, hi], t) => [Math.min(lo, t), Math.max(hi, t)], [Infinity, -Infinity]);
    const [plan, past, loaded, logs, imported] = await Promise.all([
      getActivePlan(user),
      PastSchedule.find({ user: user._id }).sort({ until: 1 }).lean(),
      loadChanges(user, from, to),
      WorkoutLog.find({ user: user._id, date: { $gte: from, $lte: to } }),
      // By time rather than day: an activity can be saved to a different day.
      starts.length
        ? WorkoutLog.find({
            user: user._id,
            'activity.startedAt': { $gte: new Date(around[0] - SAME_START_MS), $lte: new Date(around[1] + SAME_START_MS) },
          })
            .select('activity.startedAt')
            .lean()
        : [],
    ]);
    const start = await trackingStart(user, plan, past);
    const importedAt = imported.map((l) => l.activity.startedAt.getTime());
    const isImported = (a) =>
      a.startedAt && importedAt.some((t) => Math.abs(t - Date.parse(a.startedAt)) <= SAME_START_MS);

    for (const [date, all] of byDate) {
      const dayLogs = logs.filter((l) => l.date === date);
      const logById = new Map(dayLogs.map((l) => [String(l.sessionId), l]));
      const toSession = (source, id) => ({ ...plain(source), _id: id, log: serializeLog(logById.get(id)) });

      // Finishing a planned session from before tracking started would start tracking on
      // that day, and turn everything since into missed days. Extra workouts don't.
      const schedule = (date < today && past.find((p) => p.until > date)) || plan;
      const planned = start && date >= start ? occurrencesOn(date, sessionsForWeekday(schedule, weekdayOf(date)), loaded) : [];
      const open = planned
        .filter((o) => o.state === 'planned' && !logById.get(o.id)?.completed)
        .map((o) => {
          const log = logById.get(o.id);
          return toSession(log && isFrozen(log, today) ? log.snapshot : o.session, o.id);
        });
      const finished = dayLogs
        .filter((l) => l.completed && !l.activity)
        .map((l) => toSession(l.snapshot, String(l.sessionId)));
      sessions[date] = [...open, ...finished];

      const fresh = all.filter((a) => !isImported(a));
      for (const a of all) if (!fresh.includes(a)) results.get(a).status = 'duplicate';
      const suggest = (status, matches) => {
        for (const [a, s] of matches) Object.assign(results.get(a), { status, sessionId: s._id });
      };
      const toPlanned = pair(fresh, open);
      suggest('planned', toPlanned);
      suggest('stats', pair(fresh.filter((a) => !toPlanned.has(a)), finished));
    }
  }
  return { today, earliest, activities: [...results.values()], sessions };
}
