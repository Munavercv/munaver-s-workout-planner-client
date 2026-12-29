import { describe, it, expect } from 'vitest';
import { setupTestDb, createUser, loginAgent } from './helpers.js';
import { Plan } from '../server/models/Plan.js';
import { User } from '../server/models/User.js';
import { WorkoutLog } from '../server/models/WorkoutLog.js';
import { addDays, todayInTz } from '../server/utils/dates.js';
import { extraFromActivity, resultsFromActivity } from '../lib/metrics.js';

setupTestDb();

const today = () => todayInTz('UTC');
const ago = (n) => addDays(today(), -n);
const run = (over) => ({ type: 'Running', title: 'Run', items: [{ name: 'Run', distance: 5, distanceUnit: 'km' }], ...over });
const LEGS = { type: 'Strength', title: 'Legs', items: [{ name: 'Squat', sets: 3, reps: '8' }] };
const activity = (date, time = '07:00', over = {}) => ({
  format: 'fit', name: null, sport: 'Running', startedAt: `${date}T${time}:00.000Z`, distanceM: 5200, movingSec: 1800, calories: 300, ...over,
});

/** A user whose plan has these sessions every day. */
async function setup({ sessions = [run(), LEGS], activatedDaysAgo = 30, email = 'a@test.dev' } = {}) {
  const user = await createUser({ email });
  const agent = await loginAgent(email);
  const days = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, sessions }));
  const plan = (await agent.post('/api/plans').send({ name: 'Daily', days })).body.plan;
  await Plan.updateOne({ _id: plan.id }, { activatedAt: new Date(Date.now() - activatedDaysAgo * 864e5) });

  const preview = async (...activities) => {
    const body = activities.map((a, i) => ({ key: String(i), date: a.date, startedAt: a.startedAt, sport: a.sport, distanceM: a.distanceM, movingSec: a.movingSec }));
    const res = await agent.post('/api/imports/preview').send({ activities: body });
    expect(res.status).toBe(200);
    return res.body;
  };
  /** Accept every suggestion, like the import sheet does. */
  const importAll = async (...activities) => {
    const { activities: found, sessions: byDate } = await preview(...activities);
    for (const [i, { status, date, sessionId }] of found.entries()) {
      if (!['planned', 'extra', 'stats'].includes(status)) continue;
      const s = byDate[date].find((x) => x._id === sessionId);
      const res = !s
        ? await agent.post(`/api/logs/${date}/extra`).send(extraFromActivity(activities[i], activities[i].sport || 'Sports'))
        : await agent.put(`/api/logs/${date}/${s._id}`).send(s.log?.completed ? { activity: activities[i] } : resultsFromActivity(s, activities[i]));
      expect(res.status).toBeLessThan(300);
    }
  };
  const day = async (date) => (await agent.get(`/api/days/${date}`)).body.day;
  const stats = async () => (await agent.get('/api/stats')).body.stats;
  const statuses = async (...a) => (await preview(...a)).activities.map((x) => x.status);
  return { user, agent, plan, preview, importAll, day, stats, statuses };
}

describe('import preview', () => {
  it('matches the planned session of the same sport, otherwise suggests an extra', async () => {
    const t = await setup();
    const r = await t.preview(activity(ago(1)), activity(ago(2), '07:00', { sport: 'Cycling' }));
    const planned = r.sessions[ago(1)];
    expect(planned.map((s) => s.title)).toEqual(['Run', 'Legs']);
    expect(r.activities).toEqual([
      { key: '0', date: ago(1), status: 'planned', sessionId: planned[0]._id },
      { key: '1', date: ago(2), status: 'extra', sessionId: null },
    ]);
    expect(await WorkoutLog.countDocuments()).toBe(0);
  });

  it('uses each session once, for the closest activity', async () => {
    const t = await setup();
    expect(await t.statuses(activity(ago(1), '07:00', { distanceM: 1000 }), activity(ago(1), '18:00'))).toEqual(['extra', 'planned']);
    const two = await setup({ email: 'b@test.dev', sessions: [run(), run({ title: 'Long', items: [{ name: 'Long', distance: 15 }] })] });
    const r = await two.preview(activity(ago(1), '07:00', { distanceM: 14000 }), activity(ago(1), '18:00'));
    const title = (a) => r.sessions[ago(1)].find((s) => s._id === a.sessionId).title;
    expect(r.activities.map(title)).toEqual(['Long', 'Run']);
  });

  it('without a sport, matches only when one cardio session is planned', async () => {
    const unknown = activity(ago(1), '07:00', { sport: null });
    expect(await (await setup()).statuses(unknown)).toEqual(['planned']);
    const t = await setup({ email: 'b@test.dev', sessions: [run(), run({ type: 'Cycling' })] });
    expect(await t.statuses(unknown)).toEqual(['extra']);
    expect(await (await setup({ email: 'c@test.dev', sessions: [LEGS] })).statuses(unknown)).toEqual(['extra']);
  });

  it("uses the user's timezone for the day", async () => {
    const t = await setup();
    await User.updateOne({ _id: t.user._id }, { timezone: 'Asia/Kolkata' });
    expect((await t.preview(activity(ago(3), '20:00'))).activities[0].date).toBe(ago(2)); // 01:30 there
  });

  it('sorts out dates that cannot be used, and accepts a chosen one', async () => {
    const t = await setup();
    const undated = { sport: 'Running', distanceM: 5000 };
    expect(await t.statuses(activity(ago(366)), activity(addDays(today(), 2)), undated, { ...undated, date: ago(1) })).toEqual([
      'tooOld', 'future', 'undated', 'planned',
    ]);
  });

  it('offers a finished session only the stats, once', async () => {
    const t = await setup();
    const id = (await t.day(ago(1))).sessions[0]._id;
    await t.agent.put(`/api/logs/${ago(1)}/${id}`).send({ completed: true, notes: 'Hard', rating: 3 });
    const r = await t.preview(activity(ago(1)));
    expect(r.activities[0]).toMatchObject({ status: 'stats', sessionId: id });

    await t.importAll(activity(ago(1)));
    expect((await t.day(ago(1))).sessions[0].log).toMatchObject({ notes: 'Hard', rating: 3, actuals: [], activity: { distanceM: 5200 } });
    expect(await t.statuses(activity(ago(1), '18:00'))).toEqual(['extra']);
  });

  it('ignores skipped sessions and breaks', async () => {
    const t = await setup();
    const id = (await t.day(ago(1))).sessions[0]._id;
    await t.agent.put(`/api/changes/${ago(1)}/${id}`).send({ kind: 'skip', reason: 'sick' });
    await t.agent.post('/api/breaks').send({ from: ago(4), to: ago(3), reason: 'travel' });
    expect(await t.statuses(activity(ago(1)), activity(ago(3)), activity(ago(2)))).toEqual(['extra', 'extra', 'planned']);
  });

  it('judges past days by the plan of that time', async () => {
    const t = await setup();
    const days = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, sessions: [{ type: 'Cycling', title: 'Ride' }] }));
    await t.agent.put(`/api/plans/${t.plan.id}`).send({ days });
    expect(await t.statuses(activity(ago(1)), activity(today(), '00:00'))).toEqual(['planned', 'extra']);
  });

  it("doesn't look at other users", async () => {
    await (await setup()).importAll(activity(ago(1)));
    const other = await setup({ email: 'b@test.dev', activatedDaysAgo: 0 });
    expect(await other.statuses(activity(ago(1)))).toEqual(['extra']);
  });

  it('validates its input', async () => {
    const { agent } = await setup();
    const status = async (activities) => (await agent.post('/api/imports/preview').send({ activities })).status;
    expect(await status([])).toBe(400);
    expect(await status([{ startedAt: null }])).toBe(400);
    expect(await status([{ key: '1', startedAt: 'yesterday' }])).toBe(400);
  });
});

describe('saving an import', () => {
  it('fills the session like the results form, and a second import adds nothing', async () => {
    const t = await setup();
    const all = [activity(ago(1)), activity(ago(1), '18:00', { name: 'Evening jog' }), activity(ago(2), '07:00', { sport: 'Cycling' })];
    await t.importAll(...all);

    const [planned, , extra] = (await t.day(ago(1))).sessions;
    expect(planned.log).toMatchObject({
      completed: true, itemsDone: [planned.items[0]._id], actuals: [{ distance: 5.2, distanceUnit: 'km', durationSec: 1800 }], activity: { calories: 300 },
    });
    expect(extra).toMatchObject({ extra: true, type: 'Running', title: 'Evening jog', items: [{ name: 'Evening jog', distance: 5.2 }] });

    expect(await WorkoutLog.countDocuments()).toBe(3);
    // Same run from another app: starts a minute later.
    expect(await t.statuses(...all, activity(ago(1), '07:01'))).toEqual(['duplicate', 'duplicate', 'duplicate', 'duplicate']);
  });

  it('spots an activity that was saved to another day', async () => {
    const t = await setup();
    await t.agent.post(`/api/logs/${ago(5)}/extra`).send(extraFromActivity(activity(ago(1)), 'Running'));
    expect(await t.statuses(activity(ago(1)))).toEqual(['duplicate']);
  });

  it('from before tracking started adds workouts but no missed days', async () => {
    const t = await setup({ activatedDaysAgo: 3 });
    const before = await t.stats();
    const old = [activity(ago(200)), activity(ago(40))];
    expect(await t.statuses(...old)).toEqual(['extra', 'extra']);
    await t.importAll(...old);
    expect(await t.stats()).toMatchObject({ trackingSince: before.trackingSince, completion12w: before.completion12w, totalWorkouts: 2 });
    const { days } = (await t.agent.get(`/api/history?from=${ago(200)}&to=${ago(4)}`)).body;
    expect(days.filter((d) => d.status === 'missed')).toEqual([]);
  });
});
