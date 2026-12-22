/** Training metrics shared by the plan editor and the "complete session" form. */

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

/** Fields to show in the results form for one item: the target's filled ones plus the type's usual ones. */
export function resultFields(item, sessionType) {
  const byType = isCardio(sessionType) ? ['min', 'distance'] : ['sets', 'reps', 'weight'];
  const filled = [
    item.sets != null && 'sets',
    item.reps && 'reps',
    item.weight && 'weight',
    item.durationSec != null && 'min',
    item.distance != null && 'distance',
  ].filter(Boolean);
  const order = ['sets', 'reps', 'weight', 'min', 'distance'];
  const set = new Set(filled.length ? filled : byType);
  return order.filter((f) => set.has(f));
}

/** The plan item with its recorded actuals (if any) applied on top. */
export function withActual(item, actual) {
  if (!actual) return item;
  const merged = { ...item };
  for (const k of ACTUAL_KEYS) merged[k] = actual[k] ?? (k === 'distanceUnit' ? item.distanceUnit : null);
  return merged;
}
