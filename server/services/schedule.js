import { Plan } from '../models/Plan.js';
import { PastSchedule } from '../models/PastSchedule.js';
import { WorkoutLog } from '../models/WorkoutLog.js';
import { dateInTz, todayInTz } from '../utils/dates.js';

/** The user's active plan (lean) or null. */
export function getActivePlan(user) {
  return Plan.findOne({ owner: user._id, isActive: true }).lean();
}

/** Sessions scheduled for a weekday in a plan or past schedule. */
export function sessionsForWeekday(plan, weekday) {
  return plan?.days?.find((d) => d.weekday === weekday)?.sessions ?? [];
}

/** The plan in force on a date: `{ _id, name, days }` or null. Today and later follow the active plan. */
export async function getPlanOn(user, date) {
  if (date < todayInTz(user.timezone)) {
    const past = await PastSchedule.findOne({ user: user._id, until: { $gt: date } })
      .sort({ until: 1 })
      .lean();
    if (past) return past.plan ? { _id: past.plan, name: past.name, days: past.days } : null;
  }
  return getActivePlan(user);
}

/** Past schedules, oldest first, with only what day statuses need. */
export function listPastSchedules(user) {
  return PastSchedule.find({ user: user._id })
    .sort({ until: 1 })
    .select('until plan activatedAt days.weekday days.sessions._id')
    .lean();
}

/**
 * Save the current schedule for the days before today. Call this before any change
 * to which sessions are scheduled, so the change only counts from today on.
 */
export async function archiveSchedule(user) {
  const today = todayInTz(user.timezone);
  const plan = await getActivePlan(user);

  if (plan) {
    // Activated today: it never applied to an earlier day.
    if (plan.activatedAt && dateInTz(plan.activatedAt, user.timezone) >= today) return;
  } else {
    // No plan until now: only worth recording if there is a past to protect.
    const mine = { user: user._id };
    const hasPast =
      (await WorkoutLog.exists({ ...mine, date: { $lt: today } })) || (await PastSchedule.exists(mine));
    if (!hasPast) return;
  }

  try {
    await PastSchedule.updateOne(
      { user: user._id, until: today },
      {
        $setOnInsert: {
          plan: plan?._id ?? null,
          name: plan?.name ?? '',
          activatedAt: plan?.activatedAt ?? null,
          days: plan?.days ?? [],
        },
      },
      { upsert: true },
    );
  } catch (err) {
    if (err?.code !== 11000) throw err; // a simultaneous change already saved it
  }
}
