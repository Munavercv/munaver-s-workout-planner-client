import { RateLimit } from '../models/RateLimit.js';
import { HttpError } from './errors.js';

/**
 * Count one hit for `key` in the current fixed window.
 * @returns {Promise<{ count: number, resetAt: Date }>}
 */
export async function hit(key, windowMs, now = Date.now()) {
  const windowIndex = Math.floor(now / windowMs);
  const resetAt = new Date((windowIndex + 1) * windowMs);
  const query = { _id: `${key}:${windowIndex}` };
  const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: resetAt } };
  const options = { upsert: true, returnDocument: 'after' };
  let doc;
  try {
    doc = await RateLimit.findOneAndUpdate(query, update, options);
  } catch (err) {
    // Two first hits raced on the upsert: the document exists now, so just increment.
    if (err?.code !== 11000) throw err;
    doc = await RateLimit.findOneAndUpdate(query, update, options);
  }
  return { count: doc.count, resetAt };
}

/** Throw 429 once `key` has been used more than `limit` times in the window. */
export async function enforceRateLimit(key, { limit, windowMs }) {
  const { count, resetAt } = await hit(key, windowMs);
  if (count > limit) {
    const err = new HttpError(429, 'Too many attempts, try again in a few minutes');
    err.retryAfter = Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000));
    throw err;
  }
}
