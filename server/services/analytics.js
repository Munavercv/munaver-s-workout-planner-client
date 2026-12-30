import { WorkoutLog } from '../models/WorkoutLog.js';
import { todayInTz } from '../utils/dates.js';
import { workoutTotals } from '../../lib/metrics.js';

const FIELDS = [
  'date extra itemsDone actuals snapshot.type',
  ...['_id', 'sets', 'durationSec', 'distance', 'distanceUnit'].map((f) => `snapshot.items.${f}`),
  ...['distanceM', 'movingSec', 'elevationM', 'calories'].map((f) => `activity.${f}`),
].join(' ');

/** Finished workouts in [from, to] as plain numbers, and every sport the user has ever logged. */
export async function workoutsBetween(user, from, to) {
  const done = { user: user._id, completed: true };
  const [logs, types] = await Promise.all([
    WorkoutLog.find({ ...done, date: { $gte: from, $lte: to } }).select(FIELDS).sort({ date: 1, _id: 1 }).lean(),
    WorkoutLog.distinct('snapshot.type', done),
  ]);
  // "running" and "Running" are the same sport.
  const byName = new Map(types.map((t) => [t.toLowerCase(), t]));
  return {
    today: todayInTz(user.timezone),
    types: [...byName.values()].sort((a, b) => a.localeCompare(b)),
    workouts: logs.map((log) => ({
      date: log.date,
      type: byName.get(log.snapshot.type.toLowerCase()) ?? log.snapshot.type,
      extra: !!log.extra,
      ...workoutTotals(log),
    })),
  };
}
