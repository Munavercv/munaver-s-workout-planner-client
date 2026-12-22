import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/**
 * One line in a session: "Squat 3 × 8–10 @ 60kg, 90s rest", "Easy run 30 min", "5 km".
 * Every metric is optional so any kind of plan can be written down.
 */
export const itemSchema = new mongoose.Schema({
  exercise: { type: ObjectId, ref: 'Exercise', default: null },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  sets: { type: Number, min: 1, max: 100, default: null },
  reps: { type: String, trim: true, maxlength: 20, default: '' }, // "12", "8-10", "AMRAP"
  weight: { type: String, trim: true, maxlength: 20, default: '' }, // "20kg", "BW"
  durationSec: { type: Number, min: 0, max: 86400, default: null },
  distance: { type: Number, min: 0, max: 1000, default: null },
  distanceUnit: { type: String, enum: ['km', 'mi', 'm'], default: 'km' },
  restSec: { type: Number, min: 0, max: 3600, default: null },
  notes: { type: String, trim: true, maxlength: 300, default: '' },
});

export const sessionSchema = new mongoose.Schema({
  type: { type: String, required: true, trim: true, maxlength: 40 }, // Strength, Running, …
  title: { type: String, trim: true, maxlength: 100, default: '' },
  notes: { type: String, trim: true, maxlength: 500, default: '' },
  items: { type: [itemSchema], default: [] },
});

const daySchema = new mongoose.Schema(
  {
    weekday: { type: Number, required: true, min: 0, max: 6 }, // 0 = Sunday
    sessions: { type: [sessionSchema], default: [] }, // empty = rest day
  },
  { _id: false },
);

export const emptyWeek = () => [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, sessions: [] }));

const planSchema = new mongoose.Schema(
  {
    owner: { type: ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    isActive: { type: Boolean, default: false },
    activatedAt: { type: Date, default: null },
    isTemplate: { type: Boolean, default: false }, // admin-only: offered to all users as a starting point
    days: { type: [daySchema], default: emptyWeek },
  },
  { timestamps: true, toJSON: { virtuals: true, versionKey: false } },
);

// At most one active plan per user.
planSchema.index(
  { owner: 1 },
  { unique: true, partialFilterExpression: { isActive: true }, name: 'one_active_plan_per_owner' },
);

export const Plan = mongoose.models.Plan || mongoose.model('Plan', planSchema);
