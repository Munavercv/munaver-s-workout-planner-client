import { WorkoutLog } from '../models/WorkoutLog.js';
import { getActivePlan, listPastSchedules, sessionsForWeekday } from './schedule.js';
import { addDays, dateInTz, eachDay, minDate, todayInTz, weekdayOf } from '../utils/dates.js';

/**
 * Day statuses:
 *  done      every planned session completed (or a workout logged on a rest day)
 *  partial   some sessions completed (past days)
 *  missed    planned sessions, none completed (past days)
 *  pending   today, not finished yet (never breaks a streak)
 *  rest      nothing planned
 *  future    after today
 *  untracked before the user started tracking (no plan yet, no logs)
 */

/** First day we hold the user accountable: first plan activation or first log, whichever is earlier. */
async function trackingStart(user, plan, past) {
  const first = await WorkoutLog.findOne({ user: user._id }).sort({ date: 1 }).select('date').lean();
  const activations = [plan, ...past]
    .filter((p) => p?.activatedAt)
    .map((p) => dateInTz(p.activatedAt, user.timezone));
  return minDate(first?.date, ...activations) || null;
}

/** What day summaries are judged against: the active plan, earlier schedules and the start date. */
async function loadContext(user) {
  const [plan, past] = await Promise.all([getActivePlan(user), listPastSchedules(user)]);
  return { today: todayInTz(user.timezone), plan, past, start: await trackingStart(user, plan, past) };
}

function statusFor({ date, today, start, planned, completed }) {
  if (date > today) return 'future';
  if (planned === 0) return completed > 0 ? 'done' : start && date >= start ? 'rest' : 'untracked';
  if (completed >= planned) return 'done';
  if (date === today) return 'pending';
  if (!start || date < start) return completed > 0 ? 'partial' : 'untracked';
  return completed > 0 ? 'partial' : 'missed';
}

/** Per-day summaries for [from, to] (inclusive). */
export async function daySummaries(user, from, to, ctx) {
  const { today, plan, past, start } = ctx ?? (await loadContext(user));
  const planOn = (date) => (date < today && past.find((p) => p.until > date)) || plan;

  const logs = await WorkoutLog.find({ user: user._id, date: { $gte: from, $lte: to } })
    .select('date sessionId completed')
    .lean();
  const logsByDate = new Map();
  for (const log of logs) {
    if (!logsByDate.has(log.date)) logsByDate.set(log.date, []);
    logsByDate.get(log.date).push(log);
  }

  return eachDay(from, to).map((date) => {
    const scheduledIds = new Set(
      sessionsForWeekday(planOn(date), weekdayOf(date)).map((s) => String(s._id)),
    );
    const dayLogs = logsByDate.get(date) || [];
    const completedLogs = dayLogs.filter((l) => l.completed);
    // Completed sessions outside that day's schedule still count as planned+done.
    const extra = completedLogs.filter((l) => !scheduledIds.has(String(l.sessionId))).length;
    const planned = scheduledIds.size + extra;
    const completed = completedLogs.length;
    return { date, planned, completed, status: statusFor({ date, today, start, planned, completed }) };
  });
}

/** Streaks, completion rates and totals. Rest days and today-in-progress never break a streak. */
export async function computeStats(user) {
  const ctx = await loadContext(user);
  const { today, start } = ctx;

  const totalWorkouts = await WorkoutLog.countDocuments({ user: user._id, completed: true });
  if (!start) {
    return {
      today,
      trackingSince: null,
      currentStreak: 0,
      longestStreak: 0,
      completion4w: null,
      completion12w: null,
      thisWeek: { planned: 0, completed: 0 },
      totalWorkouts,
    };
  }

  const from = minDate(start, addDays(today, -83));
  const days = await daySummaries(user, from, today, ctx);

  // Current streak: walk back from today.
  let currentStreak = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const { status } = days[i];
    if (status === 'done') currentStreak++;
    else if (status === 'rest' || status === 'pending') continue;
    else break;
  }

  // Longest streak: walk forward.
  let longestStreak = 0;
  let run = 0;
  for (const { status } of days) {
    if (status === 'done') longestStreak = Math.max(longestStreak, ++run);
    else if (status === 'rest' || status === 'pending' || status === 'untracked') continue;
    else run = 0;
  }

  const rate = (windowDays) => {
    const since = addDays(today, -(windowDays - 1));
    let planned = 0;
    let completed = 0;
    for (const d of days) {
      if (d.date < since || d.date < start) continue;
      if (d.status === 'pending') continue; // don't penalise today before it's over
      planned += d.planned;
      completed += Math.min(d.completed, d.planned);
    }
    return planned ? Math.round((completed / planned) * 100) : null;
  };

  // This week = Monday..Sunday containing today.
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const week = days.filter((d) => d.date >= monday);
  const weekAhead = await daySummaries(user, addDays(today, 1), addDays(monday, 6), ctx);
  const thisWeek = {
    planned: [...week, ...weekAhead].reduce((n, d) => n + d.planned, 0),
    completed: week.reduce((n, d) => n + d.completed, 0),
  };

  return {
    today,
    trackingSince: start,
    currentStreak,
    longestStreak,
    completion4w: rate(28),
    completion12w: rate(84),
    thisWeek,
    totalWorkouts,
  };
}
