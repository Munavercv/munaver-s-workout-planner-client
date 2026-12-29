import { WorkoutLog } from '../models/WorkoutLog.js';
import { getActivePlan, listPastSchedules, sessionsForWeekday } from './schedule.js';
import { loadChanges, occurrencesOn } from './occurrences.js';
import { addDays, dateInTz, eachDay, minDate, todayInTz, weekdayOf } from '../utils/dates.js';

/**
 * Day statuses:
 *  done      every planned session completed (or a workout logged on a rest day)
 *  partial   some sessions completed (past days)
 *  missed    planned sessions, none completed (past days)
 *  pending   today, not finished yet (never breaks a streak)
 *  rest      nothing planned
 *  skipped   everything planned was skipped (sick, travel…); like rest, never breaks a streak
 *  future    after today
 *  untracked before the user started tracking (no plan yet, no logs)
 */

/** First day we hold the user accountable: first plan activation or first log, whichever is earlier. */
export async function trackingStart(user, plan, past) {
  const firstLog = (extra) =>
    WorkoutLog.findOne({ user: user._id, extra: extra || { $ne: true } })
      .sort({ date: 1 })
      .select('date')
      .lean();
  const [first, firstExtra] = await Promise.all([firstLog(false), firstLog(true)]);
  const activations = [plan, ...past]
    .filter((p) => p?.activatedAt)
    .map((p) => dateInTz(p.activatedAt, user.timezone));
  // An extra workout only starts tracking if no plan applied then; otherwise the days
  // between it and the plan's start would turn into missed days.
  const older = firstExtra && past.find((p) => p.until > firstExtra.date);
  const extraStart = firstExtra && !(older ? older.plan : plan) ? firstExtra.date : null;
  return minDate(first?.date, extraStart, ...activations) || null;
}

/** What day summaries are judged against: the active plan, earlier schedules and the start date. */
async function loadContext(user) {
  const [plan, past] = await Promise.all([getActivePlan(user), listPastSchedules(user)]);
  return { today: todayInTz(user.timezone), plan, past, start: await trackingStart(user, plan, past) };
}

function statusFor({ date, today, start, planned, completed, skipped }) {
  if (date > today) return 'future';
  if (planned === 0) {
    if (completed > 0) return 'done';
    if (!start || date < start) return 'untracked';
    return skipped > 0 ? 'skipped' : 'rest';
  }
  if (completed >= planned) return 'done';
  if (date === today) return 'pending';
  if (!start || date < start) return completed > 0 ? 'partial' : 'untracked';
  return completed > 0 ? 'partial' : 'missed';
}

/** Per-day summaries for [from, to] (inclusive). */
export async function daySummaries(user, from, to, ctx) {
  const { today, plan, past, start } = ctx ?? (await loadContext(user));
  const planOn = (date) => (date < today && past.find((p) => p.until > date)) || plan;

  const [logs, loaded] = await Promise.all([
    WorkoutLog.find({ user: user._id, date: { $gte: from, $lte: to } })
      .select('date sessionId completed extra')
      .lean(),
    loadChanges(user, from, to),
  ]);
  const logsByDate = new Map();
  for (const log of logs) {
    if (!logsByDate.has(log.date)) logsByDate.set(log.date, []);
    logsByDate.get(log.date).push(log);
  }

  return eachDay(from, to).map((date) => {
    const completedLogs = (logsByDate.get(date) || []).filter((l) => l.completed);
    const doneIds = new Set(completedLogs.map((l) => String(l.sessionId)));
    const occurrences = occurrencesOn(date, sessionsForWeekday(planOn(date), weekdayOf(date)), loaded);
    // Skipped and moved-away sessions aren't expected that day, unless done anyway.
    const expected = new Set(
      occurrences.filter((o) => o.state === 'planned' || doneIds.has(o.id)).map((o) => o.id),
    );
    const skipped = occurrences.filter((o) => o.state === 'skipped' && !doneIds.has(o.id)).length;
    // Completed sessions outside that day's schedule still count as planned+done.
    const unscheduled = [...doneIds].filter((id) => !expected.has(id)).length;
    const planned = expected.size + unscheduled;
    const completed = doneIds.size;
    const extra = completedLogs.filter((l) => l.extra).length;
    const status = statusFor({ date, today, start, planned, completed, skipped });
    return { date, planned, completed, skipped, extra, status };
  });
}

/** Streaks, completion rates and totals. Rest days, skipped days and today-in-progress never break a streak. */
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
    else if (['rest', 'skipped', 'pending'].includes(status)) continue;
    else break;
  }

  // Longest streak: walk forward.
  let longestStreak = 0;
  let run = 0;
  for (const { status } of days) {
    if (status === 'done') longestStreak = Math.max(longestStreak, ++run);
    else if (['rest', 'skipped', 'pending', 'untracked'].includes(status)) continue;
    else run = 0;
  }

  const rate = (windowDays) => {
    const since = addDays(today, -(windowDays - 1));
    let planned = 0;
    let completed = 0;
    for (const d of days) {
      if (d.date < since || d.date < start) continue;
      if (d.status === 'pending') continue; // don't penalise today before it's over
      // Extra workouts are a bonus: they don't make up for planned ones.
      planned += d.planned - d.extra;
      completed += Math.min(d.completed, d.planned) - d.extra;
    }
    return planned ? Math.round((completed / planned) * 100) : null;
  };

  // This week = Monday..Sunday containing today. Days before tracking started weren't
  // really planned; counting them would put the first week's goal out of reach.
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const week = days.filter((d) => d.date >= monday && d.status !== 'untracked');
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
