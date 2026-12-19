/**
 * Client-generated 24-hex ids (Mongo ObjectId format) for new sessions/items.
 * Keeping ids stable across saves is what ties workout logs to plan sessions.
 */
export function newId() {
  const seconds = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0');
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return seconds + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
