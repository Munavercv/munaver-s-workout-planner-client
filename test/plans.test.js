import { describe, it, expect } from 'vitest';
import { setupTestDb, createUser, loginAgent } from './helpers.js';
import { Plan } from '../server/models/Plan.js';

setupTestDb();

const strengthDay = (weekday) => ({
  weekday,
  sessions: [
    {
      type: 'Strength',
      title: 'Upper body',
      items: [
        { name: 'Push-up', sets: 3, reps: '12' },
        { name: 'Plank', durationSec: 60 },
      ],
    },
  ],
});

async function twoUsers() {
  await createUser({ email: 'a@test.dev', name: 'A' });
  await createUser({ email: 'b@test.dev', name: 'B' });
  return { a: await loginAgent('a@test.dev'), b: await loginAgent('b@test.dev') };
}

describe('plans', () => {
  it('creates a plan with 7 normalized days; first plan becomes active', async () => {
    const { a } = await twoUsers();
    const res = await a.post('/api/plans').send({ name: 'Base', days: [strengthDay(1)] });
    expect(res.status).toBe(201);
    expect(res.body.plan.isActive).toBe(true);
    expect(res.body.plan.days).toHaveLength(7);
    expect(res.body.plan.days[1].sessions[0].items[0]).toMatchObject({ name: 'Push-up', sets: 3, reps: '12' });

    const second = await a.post('/api/plans').send({ name: 'Second' });
    expect(second.body.plan.isActive).toBe(false);
  });

  it('plans are private: other users get 404 and never see them in lists', async () => {
    const { a, b } = await twoUsers();
    const { body } = await a.post('/api/plans').send({ name: 'Mine' });
    const id = body.plan.id;

    expect((await b.get(`/api/plans/${id}`)).status).toBe(404);
    expect((await b.put(`/api/plans/${id}`).send({ name: 'Hacked' })).status).toBe(404);
    expect((await b.delete(`/api/plans/${id}`)).status).toBe(404);
    expect((await b.post(`/api/plans/${id}/activate`)).status).toBe(404);
    expect((await b.get('/api/plans')).body.plans).toHaveLength(0);
    expect((await a.get(`/api/plans/${id}`)).body.plan.name).toBe('Mine');
  });

  it('only one plan is active at a time', async () => {
    const { a } = await twoUsers();
    const p1 = (await a.post('/api/plans').send({ name: 'One' })).body.plan;
    const p2 = (await a.post('/api/plans').send({ name: 'Two' })).body.plan;

    const res = await a.post(`/api/plans/${p2.id}/activate`);
    expect(res.body.plan.isActive).toBe(true);
    const plans = (await a.get('/api/plans')).body.plans;
    expect(plans.filter((p) => p.isActive).map((p) => p.id)).toEqual([p2.id]);
    expect(plans.find((p) => p.id === p1.id).isActive).toBe(false);
  });

  it('preserves session/item ids sent by the client across saves', async () => {
    const { a } = await twoUsers();
    const plan = (await a.post('/api/plans').send({ name: 'P', days: [strengthDay(2)] })).body.plan;
    const session = plan.days[2].sessions[0];

    const days = plan.days.map((d) => ({ weekday: d.weekday, sessions: d.sessions }));
    days[2].sessions[0].title = 'Renamed';
    const saved = (await a.put(`/api/plans/${plan.id}`).send({ days })).body.plan;
    expect(saved.days[2].sessions[0]._id).toBe(session._id);
    expect(saved.days[2].sessions[0].title).toBe('Renamed');
  });

  it('validates plan input', async () => {
    const { a } = await twoUsers();
    const res = await a.post('/api/plans').send({
      name: '',
      days: [{ weekday: 9, sessions: [{ type: '', items: [{ name: '' }] }] }],
    });
    expect(res.status).toBe(400);
  });

  it('duplicate makes an independent copy with fresh ids', async () => {
    const { a } = await twoUsers();
    const plan = (await a.post('/api/plans').send({ name: 'P', days: [strengthDay(3)] })).body.plan;
    const copy = (await a.post(`/api/plans/${plan.id}/duplicate`)).body.plan;
    expect(copy.name).toBe('P (copy)');
    expect(copy.isActive).toBe(false);
    expect(copy.days[3].sessions[0]._id).not.toBe(plan.days[3].sessions[0]._id);
    expect(copy.days[3].sessions[0].items).toHaveLength(2);
  });

  it('only admins can mark templates; users copy them into an independent plan', async () => {
    await createUser({ email: 'admin@test.dev', role: 'admin' });
    const admin = await loginAgent('admin@test.dev');
    const { a } = await twoUsers();

    const userTry = (await a.post('/api/plans').send({ name: 'Sneaky', isTemplate: true })).body.plan;
    expect(userTry.isTemplate).toBe(false);

    const tpl = (await admin.post('/api/plans').send({ name: 'Beginner', isTemplate: true, days: [strengthDay(1)] })).body.plan;
    expect(tpl.isTemplate).toBe(true);

    const templates = (await a.get('/api/plans/templates')).body.templates;
    expect(templates.map((t) => t.name)).toEqual(['Beginner']);

    const mine = (await a.post(`/api/plans/templates/${tpl.id}/copy`)).body.plan;
    expect(mine.isTemplate).toBe(false);
    expect(mine.id).not.toBe(tpl.id);

    // Editing my copy leaves the template untouched.
    await a.put(`/api/plans/${mine.id}`).send({ name: 'My version', days: [] });
    const fresh = await Plan.findById(tpl.id);
    expect(fresh.name).toBe('Beginner');
    expect(fresh.days[1].sessions).toHaveLength(1);
  });

  it("strips references to other users' private exercises", async () => {
    const { a, b } = await twoUsers();
    const exB = (await b.post('/api/exercises').send({ name: 'Secret move' })).body.exercise;
    const exA = (await a.post('/api/exercises').send({ name: 'My move' })).body.exercise;

    const plan = (
      await a.post('/api/plans').send({
        name: 'P',
        days: [{ weekday: 1, sessions: [{ type: 'Strength', items: [
          { name: 'Mine', exercise: exA.id },
          { name: 'Theirs', exercise: exB.id },
        ] }] }],
      })
    ).body.plan;
    const items = plan.days[1].sessions[0].items;
    expect(items[0].exercise).toBe(exA.id);
    expect(items[1].exercise).toBeNull();
  });
});
