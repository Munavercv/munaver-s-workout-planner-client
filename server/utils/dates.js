import { formatInTimeZone } from 'date-fns-tz';

/**
 * Calendar dates are handled as 'YYYY-MM-DD' strings in the user's timezone.
 * Arithmetic is done in UTC so DST never shifts a day.
 */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateStr(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Today's date in the given IANA timezone. */
export function todayInTz(tz, now = new Date()) {
  return formatInTimeZone(now, tz || 'UTC', 'yyyy-MM-dd');
}

/** Calendar date of an instant in the given timezone. */
export function dateInTz(date, tz) {
  return formatInTimeZone(date, tz || 'UTC', 'yyyy-MM-dd');
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(dateStr) {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay();
}

export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Inclusive list of dates from `from` to `to`. */
export function eachDay(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function minDate(...dates) {
  return dates.filter(Boolean).sort()[0];
}
