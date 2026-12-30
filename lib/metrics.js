/** Training metrics shared by the plan editor and the "complete session" form. */
import { formatDuration } from './format.js';

const CARDIO = ['running', 'cycling', 'swimming', 'walking', 'hiking'];

export const isCardio = (sessionType) => CARDIO.includes(String(sessionType).toLowerCase());

/** Which metric fields show in the main row, by session type. The rest live under "More". */
export function primaryFields(sessionType) {
  return isCardio(sessionType) ? ['min', 'distance', 'unit', 'rest'] : ['sets', 'reps', 'weight', 'min'];
}

/** Metrics that can be recorded as actual results (rest is a target only). */
export const ACTUAL_KEYS = ['sets', 'reps', 'weight', 'durationSec', 'distance', 'distanceUnit'];

/** Pick the recordable metrics from a plan item. */
export const targetMetrics = (item) =>
  Object.fromEntries(ACTUAL_KEYS.map((k) => [k, item[k] ?? (k === 'distanceUnit' ? 'km' : null)]));

/**
 * Fields to show in the results form for one item: the target's filled ones, or else the
 * type's usual ones. `also` adds fields that have a result without a target (e.g. imported).
 */
export function resultFields(item, sessionType, also = []) {
  const byType = isCardio(sessionType) ? ['min', 'distance'] : ['sets', 'reps', 'weight'];
  const filled = [
    item.sets != null && 'sets',
    item.reps && 'reps',
    item.weight && 'weight',
    item.durationSec != null && 'min',
    item.distance != null && 'distance',
  ].filter(Boolean);
  const order = ['sets', 'reps', 'weight', 'min', 'distance'];
  const set = new Set([...(filled.length ? filled : byType), ...also]);
  return order.filter((f) => set.has(f));
}

/** The plan item with its recorded actuals (if any) applied on top. */
export function withActual(item, actual) {
  if (!actual) return item;
  const merged = { ...item };
  for (const k of ACTUAL_KEYS) merged[k] = actual[k] ?? (k === 'distanceUnit' ? item.distanceUnit : null);
  return merged;
}

/** Rows of the results form by item id: today's targets, or what was recorded before. */
export function resultRows(session, log) {
  const ticked = new Set(log?.itemsDone || []);
  const actuals = new Map((log?.actuals || []).map((a) => [a.item, a]));
  return Object.fromEntries(
    session.items.map((item) => {
      const metrics = targetMetrics(withActual(item, actuals.get(item._id)));
      return [
        item._id,
        {
          // Editing, or ticked during the workout: keep those ticks. Otherwise assume all done.
          done: log?.completed || ticked.size ? ticked.has(item._id) : true,
          ...metrics,
          also: [metrics.durationSec != null && 'min', metrics.distance != null && 'distance'].filter(Boolean),
        },
      ];
    }),
  );
}

/** The part of a log update that finishes a session with these rows. */
export function resultsBody(session, rows) {
  const doneItems = session.items.filter((i) => rows[i._id].done);
  return {
    completed: true,
    itemsDone: doneItems.map((i) => i._id),
    actuals: doneItems.map((i) => {
      const r = rows[i._id];
      return {
        item: i._id,
        sets: r.sets,
        reps: r.reps || '',
        weight: r.weight || '',
        durationSec: r.durationSec,
        distance: r.distance,
        distanceUnit: r.distanceUnit || 'km',
      };
    }),
  };
}

// ---- Imported activities (see lib/activity-file.js) ----

/** Highest accepted value of each imported number. Shared with the API's validation. */
export const ACTIVITY_LIMITS = {
  distanceM: 2_000_000,
  movingSec: 7 * 86400,
  elapsedSec: 30 * 86400,
  elevationM: 50_000,
  calories: 50_000,
  avgHr: 250,
  maxHr: 250,
  maxSpeed: 150, // m/s
};

/**
 * The item an imported activity's distance and time belong to, or null when that isn't
 * clear: a file covers the whole session, so its totals don't fit one of several parts.
 */
export function activityItem(items, sessionType) {
  const only = (list) => (list.length === 1 ? list[0] : null);
  const withDistance = items.filter((i) => i.distance != null);
  if (withDistance.length) return only(withDistance);
  if (isCardio(sessionType)) {
    const timed = items.filter((i) => i.durationSec != null);
    return only(timed.length ? timed : items);
  }
  const single = only(items);
  return single?.durationSec != null ? single : null;
}

const METRES = { km: 1000, mi: 1609.344, m: 1 };

/** `item` with the activity's distance and time, in the item's own unit. Unknown values are left alone. */
export function withActivity(item, { distanceM, movingSec }) {
  const next = { ...item };
  if (distanceM != null) {
    // Items hold up to 1000 of a unit, so a long distance in metres becomes km.
    const unit = item.distanceUnit === 'm' && distanceM > 1000 ? 'km' : item.distanceUnit || 'km';
    const distance = Math.round((distanceM / METRES[unit]) * 100) / 100;
    if (distance <= 1000) Object.assign(next, { distance, distanceUnit: unit });
  }
  if (movingSec != null && movingSec <= 86400) next.durationSec = movingSec;
  return next;
}

/**
 * A finished log's totals. An imported activity's numbers win; otherwise the recorded results
 * of the ticked items are added up. Plan targets never count, and unknown numbers are null.
 * An extra workout has no plan: its items say what was done, unless edited since.
 */
export function workoutTotals({ activity, itemsDone = [], actuals = [], extra, snapshot }) {
  const ticked = new Set(itemsDone.map(String));
  const byItem = new Map(extra ? (snapshot?.items || []).map((i) => [String(i._id), i]) : []);
  for (const a of actuals) byItem.set(String(a.item), a);
  const results = [...byItem].filter(([id]) => ticked.has(id)).map(([, result]) => result);
  // Time and distance are per set: 3 × 45 s, 6 × 400 m.
  const sum = (value) => results.reduce((n, a) => n + (value(a) ?? 0) * (a.sets || 1), 0) || null;
  const distance = sum((a) => a.distance && a.distance * METRES[a.distanceUnit || 'km']);
  return {
    distanceM: activity?.distanceM ?? (distance && Math.round(distance)),
    movingSec: activity?.movingSec ?? sum((a) => a.durationSec),
    elevationM: activity?.elevationM ?? null,
    calories: activity?.calories ?? null,
    miles: results.some((a) => a.distance && a.distanceUnit === 'mi'),
  };
}

/** An item's distance and time targets in the units activities use. */
export const activityTarget = (item) => ({
  distanceM: item.distance == null ? null : item.distance * METRES[item.distanceUnit || 'km'],
  movingSec: item.durationSec ?? null,
});

/** A results form row with the activity filled in. */
export const fillRow = (row, activity) => ({ ...withActivity(row, activity), done: true, also: ['min', 'distance'] });

/** What to save to finish `session` with an imported activity, as the results form would by default. */
export function resultsFromActivity(session, activity) {
  const rows = resultRows(session, session.log);
  const target = activityItem(session.items, session.type);
  if (target) rows[target._id] = fillRow(rows[target._id], activity);
  return { ...resultsBody(session, rows), activity };
}

/** An imported activity as an extra workout. */
export function extraFromActivity(activity, type) {
  const title = activity.name || '';
  const item = withActivity({ name: title || type, durationSec: null, distance: null, distanceUnit: 'km' }, activity);
  return { type, title, items: [item], activity };
}

/** An imported activity's numbers for display: `[{ key, label, value }]`, known ones only. */
export function activityStats(activity, { sessionType, miles = false } = {}) {
  const { distanceM, movingSec, elevationM, calories, avgHr, maxHr, maxSpeed } = activity;
  const unit = miles ? 'mi' : 'km';
  const per = (metres) => {
    const s = Math.round((movingSec / distanceM) * metres);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const speed = (mps) => `${((mps * 3600) / METRES[unit]).toFixed(1)} ${miles ? 'mph' : 'km/h'}`;
  const type = String(activity.sport || sessionType).toLowerCase();

  const stats = [];
  const add = (key, label, value) => stats.push({ key, label, value });
  if (distanceM != null) add('distance', 'Distance', `${Math.round((distanceM / METRES[unit]) * 100) / 100} ${unit}`);
  if (movingSec != null) add('time', 'Time', formatDuration(movingSec));
  if (distanceM && movingSec) {
    if (type === 'swimming') add('pace', 'Avg pace', `${per(100)} /100 m`);
    else if (['running', 'walking', 'hiking'].includes(type)) add('pace', 'Avg pace', `${per(METRES[unit])} /${unit}`);
    else add('speed', 'Avg speed', speed(distanceM / movingSec));
  }
  if (maxSpeed != null && type === 'cycling') add('maxSpeed', 'Max speed', speed(maxSpeed));
  if (elevationM != null) add('elevation', 'Elevation', `${elevationM} m`);
  if (calories != null) add('calories', 'Calories', `${calories} kcal`);
  if (avgHr != null) add('avgHr', 'Avg heart rate', `${avgHr} bpm`);
  if (maxHr != null) add('maxHr', 'Max heart rate', `${maxHr} bpm`);
  return stats;
}
