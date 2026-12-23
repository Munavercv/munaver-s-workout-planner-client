import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const SKIP_REASONS = ['sick', 'travel', 'other'];

/**
 * A one-off change to one planned session on one date: skipped, or moved to another
 * day. The weekly plan itself is not touched.
 *
 * On its new day a moved session uses this document's `_id` as its session id, so it
 * never clashes with the same weekly session (e.g. when moved exactly a week).
 */
const sessionChangeSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    date: { type: String, required: true, match: DATE }, // the day it was planned for
    sessionId: { type: ObjectId, required: true },
    kind: { type: String, enum: ['skip', 'move'], required: true },
    reason: { type: String, enum: [...SKIP_REASONS, null], default: null }, // skip only
    toDate: { type: String, match: DATE, default: null }, // move only
    snapshot: { type: mongoose.Schema.Types.Mixed, default: null }, // move only: the session as it was
    plan: { type: ObjectId, ref: 'Plan', default: null },
  },
  { timestamps: true },
);

sessionChangeSchema.index({ user: 1, date: 1, sessionId: 1 }, { unique: true });
sessionChangeSchema.index({ user: 1, toDate: 1 });

export const SessionChange =
  mongoose.models.SessionChange || mongoose.model('SessionChange', sessionChangeSchema);
