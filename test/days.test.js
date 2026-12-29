import { describe, it, expect } from 'vitest';
import { setupTestDb, createUser, loginAgent } from './helpers.js';
import { Plan } from '../server/models/Plan.js';
import { WorkoutLog } from '../server/models/WorkoutLog.js';
import { PastSchedule } from '../server/models/PastSchedule.js';
import { addDays, todayInTz, weekdayOf } from '../server/utils/dates.js';

setupTestDb();

const TZ = 'UTC';
const session = (title) => ({ type: 'Strength', title, items: [{ name: 'Squat', sets: 3, reps: '8' }, { name: 'Lunge', sets: 2, reps: '10' }] });

/** User with a plan that has one session every day except `restWeekdays`. */
async function setup({ restWeekdays = [], activatedDaysAgo = 30 } = {}) {
  const user = await createUser({ email: 'a@test.dev' });
  const agent = await loginAgent('a@test.dev');
  const days = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    sessions: restWeekdays.includes(weekday) ? [] : [session(`Day ${weekday}`)],
  }));
  const plan = (await agent.post('/api/plans').send({ name: 'Daily', days })).body.plan;
  await Plan.updateOne({ _id: plan.id }, { activatedAt: new Date(Date.now() - activatedDaysAgo * 864e5) });
  const today = todayInTz(TZ);
  const sessionIdFor = (date) => plan.days[weekdayOf(date)].sessions[0]?._id;
  return { user, agent, plan, today, sessionIdFor };
}

const tick = (agent, date, sessionId, body = { completed: true }) =>
  agent.put(`/api/logs/${date}/${sessionId}`).send(body);

describe('today & logging', () => {
  it("GET /today returns today's sessions with no log yet", async () => {
    const { agent, today } = await setup();
    const { day } = (await agent.get('/api/today')).body;
    expect(day.date).toBe(today);
    expect(day.isToday).toBe(true);
    expect(day.plan.name).toBe('Daily');
    expect(day.sessions).toHaveLength(1);
    expect(day.sessions[0].log).toBeNull();
  });

  it('returns no sessions and no plan when the user has no active plan', async () => {
    await createUser({ email: 'n@test.dev' });
    const agent = await loginAgent('n@test.dev');
    const { day } = (await agent.get('/api/today')).body;
    expect(day.plan).toBeNull();
    expect(day.sessions).toEqual([]);
  });

  it('ticks a session, tracks items, and survives reload', async () => {
    const { agent, today, sessionIdFor } = await setup();
    const sid = sessionIdFor(today);
    const itemId = (await agent.get('/api/today')).body.day.sessions[0].items[0]._id;

    let res = await tick(agent, today, sid, { itemsDone: [itemId, 'ffffffffffffffffffffffff'] });
    expect(res.status).toBe(200);
    expect(res.body.day.sessions[0].log.itemsDone).toEqual([itemId]); // unknown ids dropped
    expect(res.body.day.sessions[0].log.completed).toBe(false);

    res = await tick(agent, today, sid, { completed: true, notes: 'Felt strong', rating: 4 });
    expect(res.body.day.sessions[0].log).toMatchObject({ completed: true, notes: 'Felt strong', rating: 4 });
    expect(res.body.day.sessions[0].log.completedAt).toBeTruthy();

    const reload = (await agent.get('/api/today')).body.day;
    expect(reload.sessions[0].log.completed).toBe(true);

    res = await tick(agent, today, sid, { completed: false });
    expect(res.body.day.sessions[0].log.completed).toBe(false);
    expect(res.body.day.sessions[0].log.completedAt).toBeNull();
  });

  it('records actual results per item when completing (unknown items ignored)', async () => {
    const { agent, today, sessionIdFor } = await setup();
    const [squat, lunge] = (await agent.get('/api/today')).body.day.sessions[0].items;

    const res = await tick(agent, today, sessionIdFor(today), {
      completed: true,
      itemsDone: [squat._id, lunge._id],
      actuals: [
        { item: squat._id, sets: 4, reps: '8', weight: '60kg' },
        { item: lunge._id, sets: 2, reps: '12', durationSec: 300, distance: 0.4, distanceUnit: 'km' },
        { item: 'ffffffffffffffffffffffff', sets: 9 },
      ],
    });
    expect(res.status).toBe(200);
    const log = res.body.day.sessions[0].log;
    expect(log.completed).toBe(true);
    expect(log.actuals).toHaveLength(2);
    expect(log.actuals[0]).toMatchObject({ item: squat._id, sets: 4, reps: '8', weight: '60kg' });
    expect(log.actuals[1]).toMatchObject({ distance: 0.4, durationSec: 300 });

    // Targets in the snapshot are unchanged.
    expect(res.body.day.sessions[0].items[0]).toMatchObject({ sets: 3, reps: '8' });

    // Editing results later replaces them.
    const again = await tick(agent, today, sessionIdFor(today), { actuals: [{ item: squat._id, sets: 5 }] });
    expect(again.body.day.sessions[0].log.actuals).toEqual([
      expect.objectContaining({ item: squat._id, sets: 5 }),
    ]);

    const bad = await tick(agent, today, sessionIdFor(today), { actuals: [{ item: squat._id, sets: -1 }] });
    expect(bad.status).toBe(400);
  });

  it('saves, keeps, replaces and removes an imported activity', async () => {
    const { agent, today, sessionIdFor } = await setup();
    const sid = sessionIdFor(today);
    const activity = {
      format: 'fit', name: null, sport: 'Running', startedAt: `${today}T06:00:00.000Z`,
      distanceM: 5230, movingSec: 1890, elapsedSec: 2000, elevationM: 45, calories: 320, avgHr: 150, maxHr: 172, maxSpeed: 4.2,
    };
    const res = await tick(agent, today, sid, { completed: true, activity: { ...activity, route: [[1, 2]] } });
    expect(res.status).toBe(200);
    const saved = async () => (await agent.get('/api/today')).body.day.sessions[0].log.activity;
    expect(await saved()).toEqual(activity); // unknown keys dropped

    await tick(agent, today, sid, { rating: 4 });
    expect(await saved()).toEqual(activity);
    await tick(agent, today, sid, { activity: { ...activity, calories: 350 } });
    expect((await saved()).calories).toBe(350);

    for (const bad of [{ calories: -1 }, { avgHr: 900 }, { format: 'json' }, { startedAt: 'yesterday' }]) {
      expect((await tick(agent, today, sid, { activity: { ...activity, ...bad } })).status).toBe(400);
    }
    await tick(agent, today, sid, { activity: null });
    expect(await saved()).toBeNull();
  });

  it('editing the plan later does not change a logged day (snapshot)', async () => {
    const { agent, plan, today, sessionIdFor } = await setup();
    await tick(agent, today, sessionIdFor(today));

    const days = plan.days.map((d) => ({ weekday: d.weekday, sessions: d.sessions }));
    days[weekdayOf(today)].sessions[0].title = 'Changed title';
    days[weekdayOf(today)].sessions[0].items = [{ name: 'Something else' }];
    await agent.put(`/api/plans/${plan.id}`).send({ days });

    const { day } = (await agent.get('/api/today')).body;
    expect(day.sessions[0].title).toBe(`Day ${weekdayOf(today)}`);
    expect(day.sessions[0].items.map((i) => i.name)).toEqual(['Squat', 'Lunge']);
  });

  it("today's unfinished session follows plan edits until it is marked done", async () => {
    const { agent, plan, today, sessionIdFor } = await setup();
    const sid = sessionIdFor(today);
    const [squat, lunge] = (await agent.get('/api/today')).body.day.sessions[0].items;
    await tick(agent, today, sid, { itemsDone: [squat._id, lunge._id] }); // ticked, not done

    // Edit today's session: retitle, keep Squat (same id), replace Lunge.
    const days = plan.days.map((d) => ({ weekday: d.weekday, sessions: d.sessions }));
    const s = days[weekdayOf(today)].sessions[0];
    s.title = 'Heavier day';
    s.items = [{ ...s.items[0], sets: 5 }, { name: 'Deadlift', sets: 3, reps: '5' }];
    await agent.put(`/api/plans/${plan.id}`).send({ days });

    let day = (await agent.get('/api/today')).body.day;
    expect(day.sessions[0].title).toBe('Heavier day');
    expect(day.sessions[0].items.map((i) => i.name)).toEqual(['Squat', 'Deadlift']);
    expect(day.sessions[0].items[0].sets).toBe(5);

    // Completing snapshots the current version; the removed item's tick is dropped.
    const res = await tick(agent, today, sid, { completed: true });
    expect(res.body.day.sessions[0].log.itemsDone).toEqual([squat._id]);
    const log = await WorkoutLog.findOne({ sessionId: sid });
    expect(log.snapshot.title).toBe('Heavier day');

    // Once done, it's frozen again.
    s.title = 'Changed after done';
    await agent.put(`/api/plans/${plan.id}`).send({ days });
    day = (await agent.get('/api/today')).body.day;
    expect(day.sessions[0].title).toBe('Heavier day');
  });

  it("an unfinished log disappears from today when its session is removed from the plan", async () => {
    const { agent, plan, today, sessionIdFor } = await setup();
    await tick(agent, today, sessionIdFor(today), { completed: true });
    await tick(agent, today, sessionIdFor(today), { completed: false }); // undone
    const days = plan.days.map((d) => ({ weekday: d.weekday, sessions: weekdayOf(today) === d.weekday ? [] : d.sessions }));
    await agent.put(`/api/plans/${plan.id}`).send({ days });
    expect((await agent.get('/api/today')).body.day.sessions).toEqual([]);
  });

  it('a past day keeps its snapshot even if it was never completed', async () => {
    const { agent, plan, today, sessionIdFor } = await setup();
    const yesterday = addDays(today, -1);
    const [squat] = (await agent.get(`/api/days/${yesterday}`)).body.day.sessions[0].items;
    await tick(agent, yesterday, sessionIdFor(yesterday), { itemsDone: [squat._id] });

    const days = plan.days.map((d) => ({ weekday: d.weekday, sessions: d.sessions }));
    days[weekdayOf(yesterday)].sessions[0].title = 'Rewritten';
    await agent.put(`/api/plans/${plan.id}`).send({ days });

    const { day } = (await agent.get(`/api/days/${yesterday}`)).body;
    expect(day.sessions[0].title).toBe(`Day ${weekdayOf(yesterday)}`);
  });

  it('keeps logged sessions visible after switching plans', async () => {
    const { agent, today, sessionIdFor } = await setup();
    await tick(agent, today, sessionIdFor(today));
    const other = (await agent.post('/api/plans').send({ name: 'Other' })).body.plan;
    await agent.post(`/api/plans/${other.id}/activate`);

    const { day } = (await agent.get('/api/today')).body;
    expect(day.plan.name).toBe('Other');
    expect(day.sessions).toHaveLength(1);
    expect(day.sessions[0]).toMatchObject({ scheduled: false, log: { completed: true } });
  });

  it('back-fills a past day but refuses future days and unknown sessions', async () => {
    const { agent, today, sessionIdFor } = await setup();
    const yesterday = addDays(today, -1);
    const tomorrow = addDays(today, 1);

    expect((await tick(agent, yesterday, sessionIdFor(yesterday))).status).toBe(200);
    expect((await agent.get(`/api/days/${yesterday}`)).body.day.sessions[0].log.completed).toBe(true);

    expect((await tick(agent, tomorrow, sessionIdFor(tomorrow))).status).toBe(400);
    expect((await tick(agent, today, 'ffffffffffffffffffffffff')).status).toBe(404);
    expect((await agent.get('/api/days/2026-02-30')).status).toBe(400);
  });

  it("users can't see or tick each other's days", async () => {
    const { today, sessionIdFor } = await setup();
    await createUser({ email: 'b@test.dev' });
    const b = await loginAgent('b@test.dev');
    expect((await tick(b, today, sessionIdFor(today))).status).toBe(404);
    expect((await b.get('/api/today')).body.day.sessions).toEqual([]);
  });
});

describe('history & stats', () => {
  it('streak counts consecutive done days; rest days and an unfinished today do not break it', async () => {
    const today = todayInTz(TZ);
    const restDay = addDays(today, -2);
    const { agent, sessionIdFor } = await setup({ restWeekdays: [weekdayOf(restDay)] });

    // Done: yesterday, (rest), 3 & 4 days ago. Missed 5 days ago. Today pending.
    for (const n of [1, 3, 4]) await tick(agent, addDays(today, -n), sessionIdFor(addDays(today, -n)));
    // Older streak of 4: 6..9 days ago (only if none of those is the rest weekday — it isn't, 7-day cycle hits -9).
    for (const n of [6, 7, 8]) await tick(agent, addDays(today, -n), sessionIdFor(addDays(today, -n)));

    const { stats } = (await agent.get('/api/stats')).body;
    expect(stats.currentStreak).toBe(3);
    // 6,7,8 done and 9 days ago is the rest weekday (same as -2) so 10.. missed => longest = 3
    expect(stats.longestStreak).toBe(3);
    expect(stats.totalWorkouts).toBe(6);

    const { days } = (await agent.get(`/api/history?from=${addDays(today, -5)}&to=${addDays(today, 1)}`)).body;
    const byOffset = Object.fromEntries(days.map((d) => [d.date, d.status]));
    expect(byOffset[addDays(today, -5)]).toBe('missed');
    expect(byOffset[addDays(today, -2)]).toBe('rest');
    expect(byOffset[addDays(today, -1)]).toBe('done');
    expect(byOffset[today]).toBe('pending');
    expect(byOffset[addDays(today, 1)]).toBe('future');
  });

  it('days before tracking started are untracked, not missed', async () => {
    const { agent } = await setup({ activatedDaysAgo: 0 });
    const today = todayInTz(TZ);
    const { days } = (await agent.get(`/api/history?from=${addDays(today, -3)}&to=${today}`)).body;
    expect(days.slice(0, 3).map((d) => d.status)).toEqual(['untracked', 'untracked', 'untracked']);
    const { stats } = (await agent.get('/api/stats')).body;
    expect(stats.currentStreak).toBe(0);
    expect(stats.completion4w).toBeNull();
    // One session a day, from today to Sunday: earlier days of the week don't count.
    expect(stats.thisWeek).toEqual({ planned: 7 - ((weekdayOf(today) + 6) % 7), completed: 0 });
  });

  it('completion rate ignores the unfinished today', async () => {
    const { agent, sessionIdFor, today } = await setup({ activatedDaysAgo: 3 });
    // 3 past days planned (−3, −2, −1); complete two of them.
    await tick(agent, addDays(today, -1), sessionIdFor(addDays(today, -1)));
    await tick(agent, addDays(today, -2), sessionIdFor(addDays(today, -2)));
    const { stats } = (await agent.get('/api/stats')).body;
    expect(stats.completion4w).toBe(67);
  });

  it('validates history range', async () => {
    const { agent } = await setup();
    expect((await agent.get('/api/history?from=2026-05-01&to=2026-04-01')).status).toBe(400);
    expect((await agent.get('/api/history?from=2020-01-01&to=2026-01-01')).status).toBe(400);
    expect((await agent.get('/api/history')).status).toBe(400);
  });

  it('logs are deleted with the user (admin delete cascade)', async () => {
    const { user, agent, today, sessionIdFor } = await setup();
    await tick(agent, today, sessionIdFor(today));
    await PastSchedule.create({ user: user._id, until: today });
    await createUser({ email: 'admin@test.dev', role: 'admin' });
    const admin = await loginAgent('admin@test.dev');

    expect((await admin.delete(`/api/admin/users/${user.id}`)).status).toBe(204);
    expect(await WorkoutLog.countDocuments({ user: user._id })).toBe(0);
    expect(await PastSchedule.countDocuments({ user: user._id })).toBe(0);
    expect(await Plan.countDocuments({ owner: user._id })).toBe(0);
  });
});

describe('plan changes only count from today', () => {
  /** Daily plan except 2 days ago's weekday (rest); every planned day of the last 13 is done. */
  async function setupDone() {
    const today = todayInTz(TZ);
    const restWeekday = weekdayOf(addDays(today, -2));
    const ctx = await setup({ restWeekdays: [restWeekday], activatedDaysAgo: 13 });
    for (let n = 1; n <= 13; n++) {
      const date = addDays(today, -n);
      if (weekdayOf(date) !== restWeekday) await tick(ctx.agent, date, ctx.sessionIdFor(date));
    }
    const stats = async () => (await ctx.agent.get('/api/stats')).body.stats;
    const past = async () =>
      (await ctx.agent.get(`/api/history?from=${addDays(today, -13)}&to=${addDays(today, -1)}`)).body.days;
    const before = { stats: await stats(), past: await past() };
    expect(before.stats).toMatchObject({ currentStreak: 11, longestStreak: 11, completion4w: 100 });
    const expectPastUnchanged = async () => {
      expect(await past()).toEqual(before.past);
      const { currentStreak, longestStreak, completion4w, trackingSince } = before.stats;
      expect(await stats()).toMatchObject({ currentStreak, longestStreak, completion4w, trackingSince });
    };
    const everyDay = (title) => [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, sessions: [session(title)] }));
    return { ...ctx, restWeekday, everyDay, expectPastUnchanged };
  }

  it('adding a session does not turn past rest days into missed days', async () => {
    const { agent, plan, today, restWeekday, expectPastUnchanged } = await setupDone();
    const days = plan.days.map((d) => (d.weekday === restWeekday ? { ...d, sessions: [session('New')] } : d));
    const updated = (await agent.put(`/api/plans/${plan.id}`).send({ days })).body.plan;
    await expectPastUnchanged();

    // The past rest day shows as rest and can't be back-filled with the new session.
    const restDay = addDays(today, -2);
    expect((await agent.get(`/api/days/${restDay}`)).body.day.sessions).toEqual([]);
    expect((await tick(agent, restDay, updated.days[restWeekday].sessions[0]._id)).status).toBe(404);

    // The new session applies the next time that weekday comes around.
    const next = (await agent.get(`/api/days/${addDays(today, 5)}`)).body.day;
    expect(next.sessions.map((s) => s.title)).toEqual(['New']);
  });

  it('removing a session does not hide past misses, which can still be back-filled', async () => {
    const { agent, plan, today, sessionIdFor } = await setup({ activatedDaysAgo: 5 });
    const yesterday = addDays(today, -1);
    const days = plan.days.map((d) => ({ ...d, sessions: d.weekday === weekdayOf(yesterday) ? [] : d.sessions }));
    await agent.put(`/api/plans/${plan.id}`).send({ days });

    const status = async () =>
      (await agent.get(`/api/history?from=${yesterday}&to=${yesterday}`)).body.days[0].status;
    expect(await status()).toBe('missed');
    expect((await tick(agent, yesterday, sessionIdFor(yesterday))).status).toBe(200);
    expect(await status()).toBe('done');
  });

  it('switching, deactivating and deleting plans leave the past alone', async () => {
    const { agent, plan, everyDay, expectPastUnchanged } = await setupDone();
    const other = (await agent.post('/api/plans').send({ name: 'Other', days: everyDay('Other') })).body.plan;
    await agent.post(`/api/plans/${other.id}/activate`);
    await expectPastUnchanged();
    await agent.post(`/api/plans/${other.id}/deactivate`);
    await expectPastUnchanged();
    await agent.post(`/api/plans/${plan.id}/activate`);
    await agent.delete(`/api/plans/${plan.id}`);
    await expectPastUnchanged();
  });

  it('several edits on one day keep the schedule from before the first', async () => {
    const { agent, user, plan, everyDay, expectPastUnchanged } = await setupDone();
    await agent.put(`/api/plans/${plan.id}`).send({ days: everyDay('A') });
    await agent.put(`/api/plans/${plan.id}`).send({ days: everyDay('B') });
    await expectPastUnchanged();
    expect(await PastSchedule.countDocuments({ user: user._id })).toBe(1);
  });

  it('each past day uses the schedule in force on that date', async () => {
    const { agent, user, plan, today } = await setup({ activatedDaysAgo: 10 });
    // Until 5 days ago nothing was planned; from then on, every day.
    await PastSchedule.create({ user: user._id, until: addDays(today, -5), plan: plan.id, days: [] });
    await agent.put(`/api/plans/${plan.id}`).send({ days: [] });
    const { days } = (await agent.get(`/api/history?from=${addDays(today, -7)}&to=${today}`)).body;
    expect(days.map((d) => d.status)).toEqual(['rest', 'rest', 'missed', 'missed', 'missed', 'missed', 'missed', 'rest']);
  });

  it('a break without a plan stays a break after activating one again', async () => {
    const { agent, user, plan, today } = await setup({ activatedDaysAgo: 10 });
    await agent.post(`/api/plans/${plan.id}/deactivate`);
    await PastSchedule.updateOne({ user: user._id }, { until: addDays(today, -3) }); // deactivated 3 days ago
    await agent.post(`/api/plans/${plan.id}/activate`);
    const { days } = (await agent.get(`/api/history?from=${addDays(today, -5)}&to=${addDays(today, -1)}`)).body;
    expect(days.map((d) => d.status)).toEqual(['missed', 'missed', 'rest', 'rest', 'rest']);
  });

  it('activating the active plan again keeps its start date', async () => {
    const { agent, plan } = await setup({ activatedDaysAgo: 10 });
    const before = (await agent.get('/api/stats')).body.stats.trackingSince;
    await agent.post(`/api/plans/${plan.id}/activate`);
    expect((await agent.get('/api/stats')).body.stats.trackingSince).toBe(before);
  });

  it("a new user's first plan can still be back-filled", async () => {
    const { agent, plan, today } = await setup({ activatedDaysAgo: 0 });
    const days = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, sessions: [session('First')] }));
    const updated = (await agent.put(`/api/plans/${plan.id}`).send({ days })).body.plan;
    const yesterday = addDays(today, -1);
    expect((await tick(agent, yesterday, updated.days[weekdayOf(yesterday)].sessions[0]._id)).status).toBe(200);
  });
});
