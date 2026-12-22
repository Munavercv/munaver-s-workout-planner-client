/** True if `tz` is an IANA timezone the runtime understands (e.g. 'Asia/Kolkata'). */
export function isValidTimezone(tz) {
  if (typeof tz !== 'string' || !tz) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
