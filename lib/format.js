/** Display helpers shared by Today, the plan editor and history. */

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Display order: Monday first. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** 90 -> "1:30", 1800 -> "30 min", 3900 -> "1 h 5 min", 45 -> "45 s". */
export function formatDuration(sec) {
  if (sec == null || sec === '') return '';
  const s = Number(sec);
  if (s < 60) return `${s} s`;
  if (s % 60 !== 0 && s < 600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const totalMin = Math.round(s / 60);
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "3 × 12 · 20kg · 45 s rest" / "30 min" / "5 km". */
export function itemSummary(item) {
  const parts = [];
  if (item.sets && item.reps) parts.push(`${item.sets} × ${item.reps}`);
  else if (item.sets) parts.push(`${item.sets} sets`);
  else if (item.reps) parts.push(/^\d+$/.test(item.reps) ? `${item.reps} reps` : item.reps);
  if (item.weight) parts.push(item.weight);
  if (item.durationSec) parts.push(formatDuration(item.durationSec));
  if (item.distance) parts.push(`${item.distance} ${item.distanceUnit || 'km'}`);
  if (item.restSec) parts.push(`${formatDuration(item.restSec)} rest`);
  return parts.join(' · ');
}

/** Why a session or a period was skipped. */
export const SKIP_REASONS = { sick: 'Sick', travel: 'Travelling', other: 'Other' };

const parse = (dateStr) => new Date(`${dateStr}T12:00:00Z`);

/** "Monday, 14 December" */
export function formatLongDate(dateStr) {
  return parse(dateStr).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

/** "14 Dec" */
export function formatShortDate(dateStr) {
  return parse(dateStr).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** "December 2026" */
export function formatMonth(year, month) {
  return new Date(Date.UTC(year, month, 1)).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function addDays(dateStr, n) {
  const d = parse(dateStr);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const toDateStr = (y, m, d) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export const weekdayOf = (dateStr) => parse(dateStr).getUTCDay();

/** Sessions planned per week and number of training days. */
export function planSummary(plan) {
  const days = plan?.days || [];
  const sessions = days.reduce((n, d) => n + (d.sessions?.length || 0), 0);
  const trainingDays = days.filter((d) => d.sessions?.length).length;
  return { sessions, trainingDays };
}
