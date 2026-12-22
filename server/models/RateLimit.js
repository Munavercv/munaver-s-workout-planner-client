import mongoose from 'mongoose';

/**
 * One counter per key and time window ("auth:<ip>:<window>"). Stored in MongoDB so
 * the limit holds across serverless instances; MongoDB's TTL monitor removes
 * expired windows (it runs about once a minute).
 */
const rateLimitSchema = new mongoose.Schema(
  {
    _id: { type: String },
    count: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);

rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimit = mongoose.models.RateLimit || mongoose.model('RateLimit', rateLimitSchema);
