/**
 * Fill a demo account with two years of made-up training, for trying out every screen.
 * Only for local databases and ones named "…dev" (planner_dev). Re-running replaces the demo account; other accounts aren't touched.
 *
 *   npm run seed:demo        then sign in as demo@example.com / demo12345
 */
import mongoose from 'mongoose';
import { getEnv } from '../server/config/env.js';
import { connectDB, disconnectDB } from '../server/config/db.js';
import { User } from '../server/models/User.js';
import { Plan } from '../server/models/Plan.js';
import { PastSchedule } from '../server/models/PastSchedule.js';
import { WorkoutLog } from '../server/models/WorkoutLog.js';
import { SessionChange } from '../server/models/SessionChange.js';
import { Break } from '../server/models/Break.js';
import { Exercise } from '../server/models/Exercise.js';
import { addDays, todayInTz, weekdayOf } from '../server/utils/dates.js';
import { computeStats } from '../server/services/history.js';

const EMAIL = 'demo@example.com';
const PASSWORD = 'demo12345';
const TIMEZONE = 'Asia/Calcutta';
const DAYS = 730;
const SWITCHED = 150; // days ago the current plan replaced the first one

// Same "random" numbers every run.
let seed = 42;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const chance = (p) => rnd() < p;
const between = (a, b) => a + rnd() * (b - a);
const pick = (list) => list[Math.floor(rnd() * list.length)];
const id = () => new mongoose.Types.ObjectId();
const plain = (obj) => JSON.parse(JSON.stringify(obj));

// Metres per second, metres climbed per km, kcal per minute, heart rate.
const SPORTS = {
  Running: { speed: 2.8, climb: 8, burn: 11, hr: 152 },
  Cycling: { speed: 6.8, climb: 10, burn: 9, hr: 138 },
  Swimming: { speed: 0.75, climb: 0, burn: 9, hr: 135 },
  Walking: { speed: 1.4, climb: 5, burn: 4, hr: 102 },
  Hiking: { speed: 1.1, climb: 45, burn: 7, hr: 124 },
};

const lift = (name, sets, reps, weight) => ({ name, sets, reps, weight, restSec: 90 });
const cardio = (type, title, distance, distanceUnit = 'km') => ({
  type,
  title,
  items: [{ name: title, distance, distanceUnit, durationSec: null }],
});

/** weekday (0 = Sunday) -> sessions; missing days are rest days. */
const FIRST_PLAN = {
  1: [cardio('Running', 'Easy run', 4)],
  3: [{ type: 'Strength', title: 'Full body', items: [lift('Squat', 3, '10', '30kg'), lift('Push-up', 3, '12', 'BW'), lift('Row', 3, '10', '20kg')] }],
  5: [cardio('Running', 'Steady run', 5)],
  0: [cardio('Walking', 'Long walk', 6)],
};
const CURRENT_PLAN = {
  1: [{ type: 'Strength', title: 'Push day', items: [lift('Bench press', 4, '8', '50kg'), lift('Overhead press', 3, '10', '30kg'), { name: 'Plank', sets: 3, durationSec: 60, restSec: 45 }] }],
  2: [cardio('Running', 'Easy run', 6), { type: 'Mobility', title: 'Stretching', items: [{ name: 'Full body stretch', durationSec: 900 }] }],
  3: [cardio('Swimming', 'Laps', 700, 'm')],
  4: [{ type: 'Strength', title: 'Legs and pull', items: [lift('Squat', 4, '8', '70kg'), lift('Deadlift', 3, '6', '90kg'), lift('Pull-up', 3, '6-8', 'BW')] }],
  6: [cardio('Cycling', 'Weekend ride', 30)],
  0: [{ type: 'Running', title: 'Intervals', items: [{ name: 'Warm-up', durationSec: 600 }, { name: 'Fast 400s', sets: 6, distance: 400, distanceUnit: 'm', restSec: 90 }, { name: 'Cool-down', durationSec: 600 }] }],
};
const EXTRAS = [
  () => cardio('Hiking', pick(['Hill trail', 'Forest loop', 'Sunrise hike']), Math.round(between(6, 14))),
  () => cardio('Walking', 'Evening walk', Math.round(between(2, 6))),
  () => cardio('Cycling', pick(['Coffee ride', 'Commute']), Math.round(between(10, 25))),
  () => cardio('Running', 'Parkrun', 5),
  () => ({ type: 'Yoga', title: 'Morning yoga', items: [{ name: 'Flow', durationSec: 1800 }] }),
  () => ({ type: 'HIIT', title: 'Quick HIIT', items: [{ name: 'Circuit', sets: 4, durationSec: 300 }] }),
  () => ({ type: 'Padel', title: 'Padel with friends', items: [{ name: 'Match', durationSec: 5400 }] }),
];
const NOTES = ['Felt strong today.', 'Tired, but got it done.', 'Too hot outside.', 'New personal best!', 'Slept badly, took it easy.'];

const toDays = (week) =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, sessions: week[weekday] || [] }));

/** Finished-session fields: results near the target, often from an imported file. */
function finish(session, date, ago, { allItems = false } = {}) {
  const sport = SPORTS[session.type];
  const fitness = 1.12 - (ago / DAYS) * 0.24; // slowly getting fitter
  const items = session.items.filter((_, i) => allItems || i === 0 || !chance(0.08));
  const actuals = items.map((i) => {
    const distance = i.distance && Math.round(i.distance * between(0.85, 1.2) * fitness * 100) / 100;
    const metres = distance && distance * (i.distanceUnit === 'm' ? 1 : 1000);
    return {
      item: i._id,
      sets: i.sets ?? null,
      reps: i.reps || '',
      weight: i.weight || '',
      distance: distance || null,
      distanceUnit: i.distanceUnit || 'km',
      durationSec: metres && sport ? Math.round(metres / (sport.speed * fitness * between(0.92, 1.08))) : (i.durationSec ?? null),
    };
  });

  let activity = null;
  if (sport && session.items.length === 1 && chance(0.6)) {
    const a = actuals[0];
    const distanceM = Math.round(a.distance * (a.distanceUnit === 'm' ? 1 : 1000));
    const movingSec = a.durationSec;
    const avgHr = Math.round(sport.hr * between(0.94, 1.06));
    activity = {
      format: pick(['fit', 'fit', 'gpx', 'tcx']),
      name: session.title,
      sport: session.type,
      startedAt: new Date(`${date}T01:00:00Z`), // 06:30 in the demo timezone
      distanceM,
      movingSec,
      elapsedSec: Math.round(movingSec * between(1.02, 1.2)),
      elevationM: sport.climb ? Math.round((distanceM / 1000) * sport.climb * between(0.5, 1.6)) : null,
      calories: Math.round((movingSec / 60) * sport.burn * between(0.9, 1.1)),
      avgHr,
      maxHr: avgHr + Math.round(between(12, 30)),
      maxSpeed: Math.round(sport.speed * between(1.4, 1.9) * 10) / 10,
    };
  }
  return {
    completed: true,
    completedAt: new Date(`${date}T03:00:00Z`),
    itemsDone: items.map((i) => i._id),
    actuals,
    activity,
    notes: chance(0.15) ? pick(NOTES) : '',
    rating: chance(0.5) ? Math.ceil(between(1.5, 5)) : null,
  };
}

/** Stop before connecting unless the database is local or its name ends in "dev". */
function checkTarget(uri) {
  // By hand: `new URL` can't read an address that lists several servers.
  const [, hosts = '', name = ''] = uri.match(/^mongodb(?:\+srv)?:\/\/(?:[^/]*@)?([^/?]+)(?:\/([^?]*))?/) ?? [];
  const local = hosts.split(',').every((h) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(h));
  if (!local && !/(^|[_-])dev$/.test(name)) {
    throw new Error(`Demo data is only for local or dev databases, not "${name || 'unnamed'}" on ${hosts || 'an unknown server'}`);
  }
  console.log(`Using "${name}" on ${local ? 'this computer' : hosts.split(',')[0]}`);
}

async function removeDemo() {
  const user = await User.findOne({ email: EMAIL });
  if (!user) return;
  await Promise.all([
    ...[WorkoutLog, SessionChange, Break, PastSchedule].map((M) => M.deleteMany({ user: user._id })),
    ...[Plan, Exercise].map((M) => M.deleteMany({ owner: user._id })),
  ]);
  await user.deleteOne();
}

async function seedDemo() {
  checkTarget(getEnv().MONGODB_URI);
  await connectDB();
  await removeDemo();

  const user = new User({ name: 'Demo', email: EMAIL, timezone: TIMEZONE, customSessionTypes: ['Padel'] });
  await user.setPassword(PASSWORD);
  await user.save();
  const mine = { user: user._id };
  const today = todayInTz(TIMEZONE);
  const switched = addDays(today, -SWITCHED);
  const at = (date) => new Date(`${date}T01:00:00Z`);

  const exercises = await Exercise.create(
    [
      ['Squat', 'Leg strength with a barbell.', 'Chest up\nKnees over toes'],
      ['Bench press', 'Chest, shoulders and triceps.', 'Shoulder blades together\nFeet on the floor'],
      ['Deadlift', 'Back and hamstrings.', 'Flat back\nBar close to the legs'],
      ['Plank', 'Core stability.', 'Straight line from head to heels'],
    ].map(([name, description, cues]) => ({ owner: user._id, name, description, cues })),
  );
  const exerciseId = new Map(exercises.map((e) => [e.name, e._id]));
  const linked = (week) =>
    toDays(week).map((d) => ({
      ...d,
      sessions: d.sessions.map((s) => ({ ...s, items: s.items.map((i) => ({ ...i, exercise: exerciseId.get(i.name) ?? null })) })),
    }));

  const first = await Plan.create({ owner: user._id, name: 'Getting started', days: linked(FIRST_PLAN) });
  const current = await Plan.create({
    owner: user._id, name: 'Strength and endurance', description: 'Six days a week, Fridays off',
    isActive: true, activatedAt: at(switched), days: linked(CURRENT_PLAN),
  });
  await PastSchedule.create({
    ...mine, until: switched, plan: first._id, name: first.name, activatedAt: at(addDays(today, -DAYS)), days: first.toObject().days,
  });

  const breaks = [
    { from: addDays(today, -340), to: addDays(today, -335), reason: 'sick' },
    { from: addDays(today, -96), to: addDays(today, -87), reason: 'travel' },
  ];
  await Break.create(breaks.map((b) => ({ ...mine, ...b })));

  const logs = [];
  const changes = [];
  for (let ago = DAYS; ago >= 1; ago--) {
    const date = addDays(today, -ago);
    const plan = date < switched ? first : current;
    const sessions = plain(plan.days.find((d) => d.weekday === weekdayOf(date)).sessions);
    const onBreak = breaks.some((b) => b.from <= date && b.to >= date);
    const recent = ago <= 12; // a current streak
    const add = (session, sessionId, fields) =>
      logs.push({ ...mine, date, sessionId, plan: plan._id, snapshot: { ...session, _id: String(sessionId) }, ...fields });

    for (const session of onBreak ? [] : sessions) {
      const roll = recent ? 0 : rnd();
      if (roll < 0.8) add(session, session._id, finish(session, date, ago));
      else if (roll < 0.86) {
        changes.push({ ...mine, date, sessionId: session._id, kind: 'skip', reason: pick(['sick', 'travel', 'other']), plan: plan._id });
      } else if (roll < 0.9) {
        // Moved to the next day, and done there.
        const _id = id();
        const toDate = addDays(date, 1);
        changes.push({ _id, ...mine, date, sessionId: session._id, kind: 'move', toDate, snapshot: session, plan: plan._id });
        logs.push({ ...mine, date: toDate, sessionId: _id, plan: plan._id, snapshot: { ...session, _id: String(_id) }, ...finish(session, toDate, ago - 1) });
      } else if (roll < 0.93 && session.items.length > 1) {
        add(session, session._id, { itemsDone: [session.items[0]._id] }); // started, not finished
      } // otherwise missed
    }

    if (!onBreak && chance(sessions.length ? 0.06 : 0.22)) {
      const sessionId = id();
      const session = plain({ ...pick(EXTRAS)(), _id: sessionId });
      session.items = session.items.map((i) => ({ ...i, _id: String(id()) }));
      const { actuals, ...done } = finish(session, date, ago, { allItems: true });
      // An extra workout has no targets: its items are the results.
      session.items = session.items.map((i, n) => ({ ...i, distance: actuals[n].distance, durationSec: actuals[n].durationSec }));
      logs.push({ ...mine, date, sessionId, snapshot: session, extra: true, ...done });
    }
  }
  await SessionChange.insertMany(changes);
  await WorkoutLog.insertMany(logs);

  const count = (f) => logs.filter(f).length;
  const stats = await computeStats(user);
  console.log(`Demo account ready: ${EMAIL} / ${PASSWORD}`);
  console.log(`${count((l) => l.completed)} finished workouts (${count((l) => l.extra)} extra, ${count((l) => l.activity)} imported), ${count((l) => !l.completed)} unfinished, ${changes.length} skipped or moved`);
  console.log(`Streak ${stats.currentStreak} days, best ${stats.longestStreak}; ${stats.completion12w}% of planned sessions in 12 weeks`);
}

seedDemo()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
