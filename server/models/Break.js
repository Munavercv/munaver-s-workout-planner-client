import mongoose from 'mongoose';
import { SKIP_REASONS } from './SessionChange.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A period (inclusive) in which everything planned is skipped, e.g. a week of travel. */
const breakSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    from: { type: String, required: true, match: DATE },
    to: { type: String, required: true, match: DATE },
    reason: { type: String, enum: SKIP_REASONS, required: true },
  },
  { timestamps: true },
);

breakSchema.index({ user: 1, from: 1 });

export const Break = mongoose.models.Break || mongoose.model('Break', breakSchema);
