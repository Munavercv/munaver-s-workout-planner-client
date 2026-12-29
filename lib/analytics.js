/** Calendar page: periods, filters and totals. Works on the rows of GET /analytics. */
import { addDays, formatMonth, formatShortDate, toDateStr, weekdayOf } from './format.js';

export const UNITS = ['week', 'month', 'year'];

/** Numbers a workout may have. Not every workout has every one. */
export const MEASURES = ['movingSec', 'distanceM', 'elevationM', 'calories'];

const parts = (date) => date.split('-').map(Number);
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1-12

/** The week (Monday first), month or year containing `date`: `{ from, to }`. */
export function periodOf(unit, date) {
  const [y, m] = parts(date);
  if (unit === 'week') {
    const from = addDays(date, -((weekdayOf(date) + 6) % 7));
    return { from, to: addDays(from, 6) };
  }
  if (unit === 'month') return { from: toDateStr(y, m - 1, 1), to: toDateStr(y, m - 1, lastDay(y, m)) };
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

/** First day of the period before (-1) or after (+1) the one containing `date`. */
export function stepPeriod(unit, date, delta) {
  const { from, to } = periodOf(unit, date);
  return periodOf(unit, delta < 0 ? addDays(from, -1) : addDays(to, 1)).from;
}

/**
 * What a period is compared with: the one before it, or while it's still going
 * only as much of that one (1-29 December against 1-29 November).
 */
export function comparisonOf(unit, period, today) {
  const before = periodOf(unit, addDays(period.from, -1));
  if (today < period.from || today >= period.to) return before;
  let to;
  if (unit === 'week') to = addDays(today, -7);
  else {
    const [, m, d] = parts(today);
    const [y, prevMonth] = parts(before.from);
    const month = unit === 'year' ? m : prevMonth;
    to = toDateStr(y, month - 1, Math.min(d, lastDay(y, month)));
  }
  return { from: before.from, to };
}

/** "22 Dec – 28 Dec", "December 2026", "2026"; part of a period is always given as dates. */
export function periodLabel(unit, { from, to }) {
  const [y, m] = parts(from);
  const whole = periodOf(unit, from).to === to;
  if (whole && unit === 'month') return formatMonth(y, m - 1);
  if (whole && unit === 'year') return String(y);
  const range = from === to ? formatShortDate(from) : `${formatShortDate(from)} – ${formatShortDate(to)}`;
  return unit === 'year' ? `${range} ${y}` : range;
}

const sameType = (a, b) => a.toLowerCase() === b.toLowerCase();

/** `type`: a sport or null for all. `kind`: 'planned', 'extra' or null for all. */
export function filterWorkouts(workouts, { type, kind }) {
  return workouts.filter(
    (w) => (!type || sameType(w.type, type)) && (!kind || w.extra === (kind === 'extra')),
  );
}

export const within = (workouts, { from, to }) => workouts.filter((w) => w.date >= from && w.date <= to);

/** Totals, and per measure how many workouts have it: `{ workouts, days, distanceM, …, known: { distanceM, … } }`. */
export function totalsOf(workouts) {
  const totals = { workouts: workouts.length, days: new Set(workouts.map((w) => w.date)).size, known: {} };
  for (const key of MEASURES) {
    const values = workouts.map((w) => w[key]).filter((v) => v != null);
    totals[key] = values.reduce((a, b) => a + b, 0);
    totals.known[key] = values.length;
  }
  return totals;
}

/** Chart bars: one per month for a year, otherwise one per day. */
export function bucketsOf(workouts, unit, period) {
  const buckets = [];
  for (let from = period.from; from <= period.to; ) {
    const to = unit === 'year' ? periodOf('month', from).to : from;
    buckets.push({ from, to, ...totalsOf(within(workouts, { from, to })) });
    from = addDays(to, 1);
  }
  return buckets;
}

/** One row per sport, the largest `measure` first. */
export function bySport(workouts, measure = 'workouts') {
  const groups = new Map();
  for (const w of workouts) {
    const key = w.type.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(w);
  }
  return [...groups.values()]
    .map((list) => ({ type: list[0].type, ...totalsOf(list) }))
    .sort((a, b) => b[measure] - a[measure] || b.workouts - a.workouts || a.type.localeCompare(b.type));
}

/** Whether most distances were recorded in miles. */
export function usesMiles(workouts) {
  const withDistance = workouts.filter((w) => w.distanceM != null);
  return withDistance.filter((w) => w.miles).length * 2 > withDistance.length;
}
