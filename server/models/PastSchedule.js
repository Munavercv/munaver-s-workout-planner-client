import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/**
 * A weekly schedule that is no longer in force, saved when the plan was edited,
 * switched, deactivated or deleted. It covers the days before `until`, back to the
 * previous PastSchedule, so past days are judged by what was planned at the time.
 */
const pastScheduleSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    until: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // exclusive, user's local date
    plan: { type: ObjectId, ref: 'Plan', default: null }, // null = no active plan in that period
    name: { type: String, default: '' },
    activatedAt: { type: Date, default: null },
    days: { type: mongoose.Schema.Types.Mixed, default: [] }, // Plan.days as it was, ids included
  },
  { timestamps: true },
);

// One per change day: the first change of a day saves the schedule that applied until then.
pastScheduleSchema.index({ user: 1, until: 1 }, { unique: true });

export const PastSchedule =
  mongoose.models.PastSchedule || mongoose.model('PastSchedule', pastScheduleSchema);
