import { describe, it, expect } from 'vitest';
import { setupTestDb, createUser, loginAgent } from './helpers.js';
import { Break } from '../server/models/Break.js';
import { Plan } from '../server/models/Plan.js';
import { SessionChange } from '../server/models/SessionChange.js';
import { WorkoutLog } from '../server/models/WorkoutLog.js';
import { addDays, todayInTz, weekdayOf } from '../server/utils/dates.js';

setupTestDb();

const today = () => todayInTz('UTC');
const ago = (n) => addDays(today(), -n);
const ahead = (n) => addDays(today(), n);
const WEEK = [0, 1, 2, 3, 4, 5, 6];
const session = (title) => ({ type: 'Strength', title, items: [{ name: 'Squat', sets: 3, reps: '8' }] });

/** A plan with one session on every day except the weekdays of `restDates`, started 10 days ago. */
async function setup({ restDates = [], activatedDaysAgo = 10 } = {}) {
  const user = await createUser({ email: 'a@test.dev' });
  const agent = await loginAgent('a@test.dev');
  const rest = restDates.map(weekdayOf);
  const days = WEEK.map((weekday) => ({
    weekday,
    sessions: rest.includes(weekday) ? [] : [session(`Day ${weekday}`)],
  }));
  const { plan } = (await agent.post('/api/plans').send({ name: 'Daily', days })).body;
  await Plan.updateOne({ _id: plan.id }, { activatedAt: new Date(Date.now() - activatedDaysAgo * 864e5) });

  const sid = (date) => plan.days[weekdayOf(date)].sessions[0]._id;
  const api = {
    done: (date, id = sid(date)) => agent.put(`/api/logs/${date}/${id}`).send({ completed: true }),
    skip: (date, id = sid(date)) => agent.put(`/api/changes/${date}/${id}`).send({ kind: 'skip', reason: 'sick' }),
    move: (date, toDate, id = sid(date)) => agent.put(`/api/changes/${date}/${id}`).send({ kind: 'move', toDate }),
    undo: (date, id = sid(date)) => agent.delete(`/api/changes/${date}/${id}`),
    extra: (date, body = session('Extra')) => agent.post(`/api/logs/${date}/extra`).send(body),
    pause: (from, to) => agent.post('/api/breaks').send({ from, to, reason: 'travel' }),
    day: async (date) => (await agent.get(`/api/days/${date}`)).body.day,
    stats: async () => (await agent.get('/api/stats')).body.stats,
    summary: async (date) => (await agent.get(`/api/history?from=${date}&to=${date}`)).body.days[0],
    status: async (date) => (await api.summary(date)).status,
  };
  return { user, agent, plan, sid, ...api };
}

describe('skipping a session', () => {
  it('keeps the streak and completion %, and can be undone', async () => {
    const t = await setup({ activatedDaysAgo: 3 });
    await t.done(ago(3));
    await t.done(ago(1));
    expect(await t.stats()).toMatchObject({ currentStreak: 1, completion4w: 67 });

    const res = await t.skip(ago(2)); // a past day
    expect(res.status).toBe(200);
    expect(res.body.day.sessions[0].change).toEqual({ kind: 'skip', reason: 'sick', toDate: null });
    expect(await t.status(ago(2))).toBe('skipped');
    expect(await t.stats()).toMatchObject({ currentStreak: 2, longestStreak: 2, completion4w: 100 });

    expect((await t.undo(ago(2))).body.day.sessions[0].change).toBeNull();
    expect(await t.status(ago(2))).toBe('missed');
    expect((await t.undo(ago(2))).status).toBe(404);
  });

  it('a skipped session done anyway counts as done', async () => {
    const t = await setup();
    await t.skip(today());
    expect(await t.status(today())).toBe('skipped');
    const { day } = (await t.done(today())).body;
    expect(day.sessions[0]).toMatchObject({ change: null, log: { completed: true } });
    expect(await t.status(today())).toBe('done');
  });

  it("refuses done sessions, unknown sessions and other people's", async () => {
    const t = await setup();
    await t.done(today());
    expect((await t.skip(today())).status).toBe(409);
    expect((await t.skip(ago(1), 'ffffffffffffffffffffffff')).status).toBe(404);
    await createUser({ email: 'b@test.dev' });
    const b = await loginAgent('b@test.dev');
    const url = `/api/changes/${ago(1)}/${t.sid(ago(1))}`;
    expect((await b.put(url).send({ kind: 'skip', reason: 'sick' })).status).toBe(404);
    await t.skip(ago(1));
    expect((await b.delete(url)).status).toBe(404);
  });
});

describe('breaks', () => {
  it('skips every day in the range, including sessions added later', async () => {
    const t = await setup({ restDates: [ago(2)] });
    await t.done(ago(4));
    expect((await t.pause(ago(3), ahead(3))).status).toBe(201);
    expect(await Promise.all([ago(3), ago(2), ago(1), today()].map(t.status))).toEqual([
      'skipped', 'rest', 'skipped', 'skipped',
    ]);
    expect((await t.stats()).currentStreak).toBe(1);

    const days = t.plan.days.map((d) => ({ ...d, sessions: [...d.sessions, session('Added')] }));
    await t.agent.put(`/api/plans/${t.plan.id}`).send({ days });
    const day = await t.day(today());
    expect(day.break).toMatchObject({ from: ago(3), to: ahead(3), reason: 'travel' });
    expect(day.sessions.map((s) => s.change?.kind)).toEqual(['break', 'break']);
  });

  it('training during a break counts', async () => {
    const t = await setup();
    await t.pause(ago(3), today());
    await t.done(ago(2));
    expect(await t.status(ago(2))).toBe('done');
    expect((await t.stats()).currentStreak).toBe(1);
  });

  it('"I\'m back" keeps earlier days skipped; removing it restores them', async () => {
    const t = await setup();
    const { id } = (await t.pause(ago(2), ahead(5))).body.break;
    expect((await t.agent.post(`/api/breaks/${id}/end`)).status).toBe(204);
    expect(await t.status(today())).toBe('pending');
    expect(await t.status(ago(1))).toBe('skipped');
    expect((await t.agent.delete(`/api/breaks/${id}`)).status).toBe(204);
    expect(await t.status(ago(1))).toBe('missed');

    // Ended on the day it started: nothing left of it.
    const second = (await t.pause(today(), ahead(2))).body.break;
    await t.agent.post(`/api/breaks/${second.id}/end`);
    expect(await Break.countDocuments()).toBe(0);
  });

  it("validates the range, refuses overlaps and other people's breaks", async () => {
    const t = await setup();
    expect((await t.pause(today(), ago(1))).status).toBe(400);
    expect((await t.pause(today(), ahead(90))).status).toBe(400);
    const created = await t.pause(today(), ahead(89));
    expect(created.status).toBe(201);
    expect((await t.pause(ahead(5), ahead(6))).status).toBe(409);
    await createUser({ email: 'b@test.dev' });
    const b = await loginAgent('b@test.dev');
    const url = `/api/breaks/${created.body.break.id}`;
    expect((await b.delete(url)).status).toBe(404);
    expect((await b.post(`${url}/end`)).status).toBe(404);
  });
});

describe('moving a session', () => {
  it("frees the original day and joins the new day's own session", async () => {
    const t = await setup();
    await t.done(ago(2));
    const res = await t.move(ago(1), today()); // missed yesterday, do it today
    expect(res.status).toBe(200);
    expect(res.body.day.sessions[0].change).toMatchObject({ kind: 'move', toDate: today() });
    expect(await t.status(ago(1))).toBe('rest');

    const day = await t.day(today());
    expect(day.sessions).toHaveLength(2);
    const moved = day.sessions[1];
    expect(moved).toMatchObject({ title: `Day ${weekdayOf(ago(1))}`, movedFrom: ago(1), change: null });

    await t.done(today(), moved._id);
    expect(await t.summary(today())).toMatchObject({ planned: 2, completed: 1, status: 'pending' });
    await t.done(today());
    expect(await t.status(today())).toBe('done');
    expect((await t.stats()).currentStreak).toBe(2);
    expect((await t.undo(ago(1))).status).toBe(409); // already done on the new day
  });

  it('is missed on the new day if not done there', async () => {
    const t = await setup({ restDates: [ago(1)] });
    await t.move(ago(2), today());
    await SessionChange.updateOne({}, { toDate: ago(1) }); // as if moved in time, a day ago
    expect(await t.status(ago(2))).toBe('rest');
    expect(await t.status(ago(1))).toBe('missed');
  });

  it('works exactly a week ahead, next to the same weekly session', async () => {
    const t = await setup();
    await t.move(today(), ahead(7));
    const { sessions } = await t.day(ahead(7));
    expect(sessions).toHaveLength(2);
    expect(new Set(sessions.map((s) => s._id)).size).toBe(2);
    expect(sessions.map((s) => s.change)).toEqual([null, null]);
  });

  it('can be moved again with its progress, and back', async () => {
    const t = await setup();
    await t.move(ago(1), today());
    const moved = (await t.day(today())).sessions[1];
    await t.agent.put(`/api/logs/${today()}/${moved._id}`).send({ itemsDone: [moved.items[0]._id] });
    expect((await t.move(today(), ahead(2), moved._id)).status).toBe(200);
    expect((await t.day(today())).sessions).toHaveLength(1);
    const later = (await t.day(ahead(2))).sessions[1];
    expect(later).toMatchObject({ movedFrom: ago(1), log: { itemsDone: [moved.items[0]._id] } });
    expect((await t.day(ago(1))).sessions[0].change.toDate).toBe(ahead(2));

    await t.move(today(), ahead(3));
    const other = (await t.day(ahead(3))).sessions[1];
    await t.move(ahead(3), today(), other._id);
    expect((await t.day(today())).sessions[0].change).toBeNull();
    expect(await SessionChange.countDocuments()).toBe(1);
  });

  it('undo restores the original day with its ticks', async () => {
    const t = await setup();
    const item = (await t.day(today())).sessions[0].items[0]._id;
    await t.agent.put(`/api/logs/${today()}/${t.sid(today())}`).send({ itemsDone: [item] });
    await t.move(today(), ahead(1));
    expect((await t.day(today())).sessions[0].log).toBeNull();
    expect((await t.done(today())).status).toBe(409); // it's planned elsewhere now
    const { day } = (await t.undo(today())).body;
    expect(day.sessions[0]).toMatchObject({ change: null, log: { itemsDone: [item] } });
    expect((await t.day(ahead(1))).sessions).toHaveLength(1);
  });

  it('survives plan edits and shows up in "next up"', async () => {
    const t = await setup();
    await t.move(today(), ahead(2));
    await t.agent.put(`/api/plans/${t.plan.id}`).send({ days: [] });
    const { next } = (await t.agent.get('/api/upcoming')).body;
    expect(next.date).toBe(ahead(2));
    expect(next.sessions.map((s) => s.title)).toEqual([`Day ${weekdayOf(today())}`]);
    await t.pause(ahead(1), ahead(7));
    expect((await t.agent.get('/api/upcoming')).body.next).toBeNull();
  });

  it('refuses done sessions and days out of range', async () => {
    const t = await setup();
    expect((await t.move(today(), ahead(8))).status).toBe(400);
    expect((await t.move(today(), ago(1))).status).toBe(400);
    expect((await t.move(today(), today())).status).toBe(400);
    expect((await t.move(ago(8), today())).status).toBe(400);
    await t.done(today());
    expect((await t.move(today(), ahead(1))).status).toBe(409);
  });
});

describe('extra workouts', () => {
  it('makes a rest day count, without touching completion %', async () => {
    const t = await setup({ restDates: [ago(2)], activatedDaysAgo: 3 });
    await t.done(ago(1));
    const before = await t.stats();
    const res = await t.extra(ago(2));
    expect(res.status).toBe(201);
    expect(res.body.day.sessions[0]).toMatchObject({ title: 'Extra', extra: true, log: { completed: true } });
    expect(await t.status(ago(2))).toBe('done');
    const after = await t.stats();
    expect(after).toMatchObject({ currentStreak: 2, totalWorkouts: 2, completion4w: before.completion4w });
  });

  it("doesn't replace a missed planned session", async () => {
    const t = await setup({ activatedDaysAgo: 2 });
    await t.done(ago(2));
    await t.extra(ago(1));
    expect(await t.status(ago(1))).toBe('partial');
    expect(await t.stats()).toMatchObject({ currentStreak: 0, completion4w: 50 });
  });

  it('works with no plan, and an old one adds no missed days', async () => {
    await createUser({ email: 'n@test.dev' });
    const agent = await loginAgent('n@test.dev');
    for (const d of [today(), ago(2)]) {
      expect((await agent.post(`/api/logs/${d}/extra`).send({ type: 'Running' })).status).toBe(201);
    }
    expect((await agent.get('/api/stats')).body.stats).toMatchObject({ currentStreak: 2, totalWorkouts: 2 });

    const t = await setup({ activatedDaysAgo: 0 });
    await t.extra(ago(5));
    expect(await t.status(ago(3))).toBe('untracked');
  });

  it('can be edited and deleted, but not un-ticked', async () => {
    const t = await setup();
    const extra = (await t.extra(today())).body.day.sessions.find((s) => s.extra);
    const url = `/api/logs/${today()}/${extra._id}`;
    const edited = await t.agent.put(url).send({ rating: 4, actuals: [{ item: extra.items[0]._id, sets: 5 }] });
    expect(edited.body.day.sessions.find((s) => s.extra).log).toMatchObject({ rating: 4, actuals: [{ sets: 5 }] });
    expect((await t.agent.put(url).send({ completed: false })).status).toBe(400);

    await t.done(today());
    expect((await t.agent.delete(`/api/logs/${today()}/${t.sid(today())}`)).status).toBe(404); // planned
    await createUser({ email: 'b@test.dev' });
    expect((await (await loginAgent('b@test.dev')).delete(url)).status).toBe(404);
    expect((await t.agent.delete(url)).body.day.sessions).toHaveLength(1);
  });

  it('can come with an imported activity', async () => {
    const t = await setup();
    const activity = { format: 'gpx', sport: 'Cycling', distanceM: 15000, movingSec: 1800, calories: null };
    const res = await t.extra(today(), { type: 'Cycling', activity });
    const extra = res.body.day.sessions.find((s) => s.extra);
    expect(extra.log.activity).toMatchObject(activity);
    expect(extra.activity).toBeUndefined(); // on the log, not in the session
    expect((await t.extra(today(), { type: 'Cycling', activity: { format: 'gpx', distanceM: -1 } })).status).toBe(400);
  });

  it('validates the day and the session', async () => {
    const t = await setup();
    expect((await t.extra(ahead(1))).status).toBe(400);
    expect((await t.extra(today(), { title: 'No type' })).status).toBe(400);
  });
});

it('deleting a user removes their changes and breaks', async () => {
  const t = await setup();
  await t.skip(today());
  await t.pause(ahead(1), ahead(2));
  await createUser({ email: 'admin@test.dev', role: 'admin' });
  const admin = await loginAgent('admin@test.dev');
  await admin.delete(`/api/admin/users/${t.user.id}`);
  expect(await SessionChange.countDocuments()).toBe(0);
  expect(await Break.countDocuments()).toBe(0);
  expect(await WorkoutLog.countDocuments()).toBe(0);
});
