import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/** What was actually done for one plan item (prefilled from the target, then edited). */
const actualSchema = new mongoose.Schema(
  {
    item: { type: ObjectId, required: true }, // snapshot item _id
    sets: { type: Number, min: 0, max: 100, default: null },
    reps: { type: String, trim: true, maxlength: 20, default: '' },
    weight: { type: String, trim: true, maxlength: 20, default: '' },
    durationSec: { type: Number, min: 0, max: 86400, default: null },
    distance: { type: Number, min: 0, max: 1000, default: null },
    distanceUnit: { type: String, enum: ['km', 'mi', 'm'], default: 'km' },
  },
  { _id: false },
);

/** Summary of an imported Strava/Komoot file. The route itself is never sent to the server. */
const num = { type: Number, min: 0, default: null };
const activitySchema = new mongoose.Schema(
  {
    format: { type: String, enum: ['fit', 'tcx', 'gpx'], required: true },
    name: { type: String, trim: true, maxlength: 100, default: null },
    sport: { type: String, trim: true, maxlength: 40, default: null },
    startedAt: { type: Date, default: null },
    distanceM: num,
    movingSec: num,
    elapsedSec: num,
    elevationM: num,
    calories: num,
    avgHr: num,
    maxHr: num,
    maxSpeed: num, // m/s
  },
  { _id: false },
);

/**
 * A user's record for one session on one calendar day.
 * `snapshot` freezes the session as it was, so editing the plan later never rewrites history.
 */
const workoutLogSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // user's local date
    sessionId: { type: ObjectId, required: true },
    plan: { type: ObjectId, ref: 'Plan', default: null },
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    extra: { type: Boolean, default: false }, // unplanned workout, not from a plan
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
    itemsDone: { type: [ObjectId], default: [] },
    actuals: { type: [actualSchema], default: [] }, // results per item, when recorded
    activity: { type: activitySchema, default: null }, // imported from a file
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    rating: { type: Number, min: 1, max: 5, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true, versionKey: false } },
);

workoutLogSchema.index({ user: 1, date: 1, sessionId: 1 }, { unique: true });

export const WorkoutLog = mongoose.models.WorkoutLog || mongoose.model('WorkoutLog', workoutLogSchema);
