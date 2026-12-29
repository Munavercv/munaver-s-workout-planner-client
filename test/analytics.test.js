import { describe, it, expect } from 'vitest';
import { setupTestDb, createUser, loginAgent } from './helpers.js';
import { addDays, todayInTz } from '../server/utils/dates.js';
import { workoutTotals } from '../lib/metrics.js';
import { bucketsOf, bySport, comparisonOf, filterWorkouts, periodLabel, periodOf, stepPeriod, totalsOf, usesMiles } from '../lib/analytics.js';

setupTestDb();

const today = () => todayInTz('UTC');
const ago = (n) => addDays(today(), -n);
const activity = (over) => ({ format: 'fit', name: null, sport: 'Running', startedAt: null, distanceM: 5200, movingSec: 1800, elevationM: 40, calories: 300, ...over });

describe('workout totals', () => {
  const log = (actuals, over) => ({ itemsDone: actuals.map((a) => a.item), actuals, activity: null, ...over });

  it('adds up recorded results in any unit, per set', () => {
    const t = workoutTotals(log([
      { item: 'a', distance: 5, distanceUnit: 'km', durationSec: 1500 },
      { item: 'b', sets: 6, distance: 400, distanceUnit: 'm' },
      { item: 'c', sets: 3, durationSec: 45 },
    ]));
    expect(t).toEqual({ distanceM: 7400, movingSec: 1635, elevationM: null, calories: null, miles: false });
    expect(workoutTotals(log([{ item: 'a', distance: 1, distanceUnit: 'mi' }]))).toMatchObject({ distanceM: 1609, miles: true });
  });

  it('prefers the imported activity, never adding both', () => {
    const typed = [{ item: 'a', distance: 5, distanceUnit: 'km', durationSec: 1500 }];
    expect(workoutTotals(log(typed, { activity: activity() }))).toMatchObject({ distanceM: 5200, movingSec: 1800, elevationM: 40, calories: 300 });
    expect(workoutTotals(log(typed, { activity: activity({ distanceM: null }) })).distanceM).toBe(5000);
  });

  it('reads an extra workout from its items, or its edited results; never a plan target', () => {
    const snapshot = { items: [{ _id: 'a', distance: 5, distanceUnit: 'km' }] };
    const extra = { itemsDone: ['a'], snapshot, extra: true };
    expect(workoutTotals(extra).distanceM).toBe(5000);
    expect(workoutTotals({ ...extra, actuals: [{ item: 'a', distance: 6, distanceUnit: 'km' }] }).distanceM).toBe(6000);
    expect(workoutTotals({ ...extra, extra: false }).distanceM).toBe(null);
  });

  it('ignores items that were not ticked, and unknown stays null', () => {
    expect(workoutTotals({ itemsDone: [], actuals: [{ item: 'a', distance: 5, distanceUnit: 'km' }] }).distanceM).toBe(null);
    expect(workoutTotals(log([{ item: 'a', sets: 3, reps: '8' }]))).toMatchObject({ distanceM: null, movingSec: null });
  });
});

describe('periods', () => {
  it('finds weeks, months and years', () => {
    expect(periodOf('week', '2027-01-01')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(periodOf('month', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(periodOf('year', '2026-05-05')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(stepPeriod('month', '2026-03-31', -1)).toBe('2026-02-01');
    expect(stepPeriod('month', '2026-12-31', 1)).toBe('2027-01-01');
    expect(stepPeriod('year', '2026-05-05', -1)).toBe('2025-01-01');
  });

  it('compares an unfinished period with the same part of the one before', () => {
    const cmp = (unit, date, now) => comparisonOf(unit, periodOf(unit, date), now);
    expect(cmp('month', '2026-12-29', '2026-12-29')).toEqual({ from: '2026-11-01', to: '2026-11-29' });
    expect(cmp('month', '2026-03-30', '2026-03-30')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(cmp('month', '2026-03-31', '2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(cmp('month', '2026-01-10', '2026-01-10')).toEqual({ from: '2025-12-01', to: '2025-12-10' });
    expect(cmp('month', '2026-10-05', '2026-12-29')).toEqual({ from: '2026-09-01', to: '2026-09-30' });
    expect(cmp('week', '2026-12-29', '2026-12-29')).toEqual({ from: '2026-12-21', to: '2026-12-22' });
    expect(cmp('year', '2028-02-29', '2028-02-29')).toEqual({ from: '2027-01-01', to: '2027-02-28' });
  });

  it('labels whole and partial periods', () => {
    expect(periodLabel('year', periodOf('year', '2026-01-01'))).toBe('2026');
    expect(periodLabel('month', periodOf('month', '2026-11-05'))).toMatch(/2026/);
    expect(periodLabel('month', { from: '2026-11-01', to: '2026-11-29' })).toMatch(/–/);
  });
});

describe('filters and groups', () => {
  const w = (date, type, over) => ({ date, type, extra: false, distanceM: null, movingSec: null, elevationM: null, calories: null, miles: false, ...over });
  const list = [
    w('2026-01-31', 'Running', { distanceM: 5000 }),
    w('2026-02-01', 'running', { distanceM: 3000, extra: true, miles: true }),
    w('2026-02-01', 'Strength'),
  ];

  it('filters by sport and kind', () => {
    expect(filterWorkouts(list, { type: '', kind: '' })).toHaveLength(3);
    expect(filterWorkouts(list, { type: 'RUNNING', kind: '' })).toHaveLength(2);
    expect(filterWorkouts(list, { type: 'Running', kind: 'extra' })).toHaveLength(1);
    expect(filterWorkouts(list, { type: '', kind: 'planned' })).toHaveLength(2);
  });

  it('totals say how many workouts they cover; bars and sports add up to them', () => {
    const t = totalsOf(list);
    expect(t).toMatchObject({ workouts: 3, days: 2, distanceM: 8000, known: { distanceM: 2, calories: 0 } });
    const year = periodOf('year', '2026-01-01');
    const months = bucketsOf(list, 'year', year);
    expect(months).toHaveLength(12);
    expect(months.map((m) => m.distanceM).slice(0, 3)).toEqual([5000, 3000, 0]);
    expect(bucketsOf(list, 'month', periodOf('month', '2026-02-01'))).toHaveLength(28);
    expect(bySport(list, 'distanceM').map((r) => [r.type, r.workouts])).toEqual([['Running', 2], ['Strength', 1]]);
    expect(usesMiles(list)).toBe(false);
    expect(usesMiles(list.slice(1))).toBe(true);
  });
});

describe('GET /analytics', () => {
  const extra = (agent, date, body) =>
    agent.post(`/api/logs/${date}/extra`).send({ type: 'Running', title: '', items: [{ name: 'Run', distance: 5, distanceUnit: 'km' }], ...body });

  it('returns finished workouts as numbers, only the user’s own', async () => {
    await createUser({ email: 'a@test.dev' });
    await createUser({ email: 'b@test.dev' });
    const agent = await loginAgent('a@test.dev');
    const other = await loginAgent('b@test.dev');
    const days = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, sessions: [{ type: 'Strength', title: 'Legs', items: [{ name: 'Plank', sets: 3, durationSec: 60 }] }] }));
    const plan = (await agent.post('/api/plans').send({ name: 'P', days })).body.plan;
    if (!plan.isActive) await agent.post(`/api/plans/${plan.id}/activate`);

    expect((await extra(agent, ago(3), { type: 'Padel', activity: activity() })).status).toBeLessThan(300);
    expect((await extra(agent, ago(40), { type: 'Hiking' })).status).toBeLessThan(300);
    expect((await extra(other, ago(3), {})).status).toBeLessThan(300);

    const get = async () => (await agent.get(`/api/analytics?from=${ago(10)}&to=${today()}`)).body;
    const s = (await agent.get('/api/today')).body.day.sessions[0];
    const item = s.items[0]._id;
    const put = (body) => agent.put(`/api/logs/${today()}/${s._id}`).send(body);
    await put({ itemsDone: [item] });
    expect((await get()).workouts).toHaveLength(1); // started, not finished

    await put({ completed: true, itemsDone: [item], actuals: [{ item, sets: 2, durationSec: 60 }] });
    const body = await get();
    expect(body.today).toBe(today());
    expect(body.types).toEqual(['Hiking', 'Padel', 'Strength']); // outside the range too
    expect(body.workouts).toEqual([
      { date: ago(3), type: 'Padel', extra: true, distanceM: 5200, movingSec: 1800, elevationM: 40, calories: 300, miles: false },
      { date: today(), type: 'Strength', extra: false, distanceM: null, movingSec: 120, elevationM: null, calories: null, miles: false },
    ]);
  });

  it('counts an extra workout logged by hand', async () => {
    await createUser({ email: 'a@test.dev' });
    const agent = await loginAgent('a@test.dev');
    await extra(agent, today(), {});
    const { workouts } = (await agent.get(`/api/analytics?from=${today()}&to=${today()}`)).body;
    expect(workouts).toMatchObject([{ type: 'Running', extra: true, distanceM: 5000 }]);
  });

  it('checks the range and needs a session', async () => {
    await createUser({ email: 'a@test.dev' });
    const agent = await loginAgent('a@test.dev');
    for (const q of ['', '?from=2026-05-01&to=2026-04-01', '?from=2020-01-01&to=2026-01-01', '?from=x&to=y']) {
      expect((await agent.get(`/api/analytics${q}`)).status).toBe(400);
      expect((await agent.get(`/api/history${q}`)).status).toBe(400);
    }
    expect((await agent.get('/api/analytics?from=2024-01-01&to=2024-12-31')).status).toBe(200);
    const { app } = await import('./helpers.js');
    const { request } = await import('./request.js');
    expect((await request(app).get('/api/analytics?from=2026-01-01&to=2026-01-02')).status).toBe(401);
  });
});
