import { Plan, emptyWeek } from '../models/Plan.js';

/** The user's active plan (lean) or null. */
export function getActivePlan(user) {
  return Plan.findOne({ owner: user._id, isActive: true }).lean();
}

/** Sessions scheduled for a weekday in a plan. */
export function sessionsForWeekday(plan, weekday) {
  return plan?.days?.find((d) => d.weekday === weekday)?.sessions ?? [];
}

/**
 * Always return 7 days ordered Sunday..Saturday, merging whatever the client sent.
 * Later entries for the same weekday win.
 */
export function normalizeDays(days = []) {
  const week = emptyWeek();
  for (const day of days) week[day.weekday] = { weekday: day.weekday, sessions: day.sessions || [] };
  return week;
}

/** Deep copy of days with all sub-document ids stripped so Mongo assigns new ones. */
export function cloneDaysWithoutIds(days) {
  return normalizeDays(
    days.map((d) => ({
      weekday: d.weekday,
      sessions: (d.sessions || []).map(({ _id, id, items, ...s }) => ({
        ...s,
        items: (items || []).map(({ _id: _i, id: _d, ...item }) => item),
      })),
    })),
  );
}

/** Make `planId` the user's only active plan. */
export async function activatePlan(user, planId) {
  await Plan.updateMany(
    { owner: user._id, isActive: true, _id: { $ne: planId } },
    { $set: { isActive: false } },
  );
  return Plan.findOneAndUpdate(
    { _id: planId, owner: user._id },
    { $set: { isActive: true, activatedAt: new Date() } },
    { returnDocument: 'after' },
  );
}
