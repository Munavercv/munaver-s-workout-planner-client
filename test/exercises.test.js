import { describe, it, expect } from 'vitest';
import { setupTestDb, createUser, loginAgent } from './helpers.js';
import { todayInTz, weekdayOf } from '../server/utils/dates.js';

setupTestDb();

async function setup() {
  await createUser({ email: 'admin@test.dev', role: 'admin' });
  await createUser({ email: 'a@test.dev' });
  await createUser({ email: 'b@test.dev' });
  return {
    admin: await loginAgent('admin@test.dev'),
    a: await loginAgent('a@test.dev'),
    b: await loginAgent('b@test.dev'),
  };
}

const yt = { kind: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ' };

describe('exercises', () => {
  it('creates with a YouTube link; rejects non-YouTube URLs as youtube', async () => {
    const { a } = await setup();
    const ok = await a.post('/api/exercises').send({ name: 'Squat', cues: 'Chest up', media: [yt] });
    expect(ok.status).toBe(201);
    expect(ok.body.exercise).toMatchObject({ name: 'Squat', isOwn: true, shared: false });

    const bad = await a.post('/api/exercises').send({ name: 'X', media: [{ kind: 'youtube', url: 'https://vimeo.com/1' }] });
    expect(bad.status).toBe(400);
  });

  it('private exercises are invisible to others; shared ones are visible but read-only', async () => {
    const { admin, a, b } = await setup();
    const priv = (await a.post('/api/exercises').send({ name: 'Private lift' })).body.exercise;
    const shared = (await admin.post('/api/exercises').send({ name: 'Shared squat', shared: true, media: [yt] })).body.exercise;
    expect(shared.shared).toBe(true);

    const bList = (await b.get('/api/exercises')).body.exercises;
    expect(bList.map((e) => e.name)).toEqual(['Shared squat']);
    expect(bList[0].isOwn).toBe(false);

    expect((await b.get(`/api/exercises/${priv.id}`)).status).toBe(404);
    expect((await b.put(`/api/exercises/${shared.id}`).send({ name: 'Mine now' })).status).toBe(404);
    expect((await b.delete(`/api/exercises/${shared.id}`)).status).toBe(404);
  });

  it('regular users cannot share exercises', async () => {
    const { a, b } = await setup();
    const ex = (await a.post('/api/exercises').send({ name: 'Mine', shared: true })).body.exercise;
    expect(ex.shared).toBe(false);
    expect((await b.get('/api/exercises')).body.exercises).toHaveLength(0);
  });

  it('copy a shared exercise into my library and edit the copy', async () => {
    const { admin, a } = await setup();
    const shared = (await admin.post('/api/exercises').send({ name: 'Deadlift', shared: true, media: [yt] })).body.exercise;
    const copy = (await a.post(`/api/exercises/${shared.id}/copy`)).body.exercise;
    expect(copy).toMatchObject({ name: 'Deadlift', isOwn: true, shared: false });
    expect(copy.media[0].url).toBe(yt.url);

    const edited = await a.put(`/api/exercises/${copy.id}`).send({ name: 'My deadlift' });
    expect(edited.body.exercise.name).toBe('My deadlift');
    expect((await admin.get(`/api/exercises/${shared.id}`)).body.exercise.name).toBe('Deadlift');
  });

  it('searches by name (case-insensitive, regex-safe)', async () => {
    const { a } = await setup();
    await a.post('/api/exercises').send({ name: 'Bench press' });
    await a.post('/api/exercises').send({ name: 'Squat (box)' });
    expect((await a.get('/api/exercises?q=BENCH')).body.exercises).toHaveLength(1);
    expect((await a.get('/api/exercises?q=(box')).body.exercises).toHaveLength(1);
  });

  it('counts the finished workouts an exercise was ticked in, per user', async () => {
    const { admin, a, b } = await setup();
    const add = async (name) => (await admin.post('/api/exercises').send({ name, shared: true })).body.exercise.id;
    const [squat, lunge] = [await add('Squat'), await add('Lunge')];
    const items = [{ name: 'Squat', exercise: squat }, { name: 'Squat again', exercise: squat }, { name: 'Lunge', exercise: lunge }, { name: 'No link' }];
    const today = todayInTz('UTC');
    const days = [{ weekday: weekdayOf(today), sessions: [{ type: 'Strength', items }] }];
    const session = (await a.post('/api/plans').send({ name: 'P', days })).body.plan.days.find((d) => d.sessions.length).sessions[0];
    const log = (body) => a.put(`/api/logs/${today}/${session._id}`).send(body);
    const counts = async (agent) =>
      Object.fromEntries((await agent.get('/api/exercises')).body.exercises.map((e) => [e.name, e.timesDone]));

    await log({ itemsDone: session.items.slice(0, 2).map((i) => i._id) });
    expect(await counts(a)).toEqual({ Squat: 0, Lunge: 0 }); // not finished yet
    await log({ completed: true });
    expect(await counts(a)).toEqual({ Squat: 1, Lunge: 0 });
    await a.post(`/api/logs/${today}/extra`).send({ type: 'Strength', items: [{ name: 'Squat', exercise: squat }] });
    expect(await counts(a)).toEqual({ Squat: 2, Lunge: 0 });
    expect(await counts(b)).toEqual({ Squat: 0, Lunge: 0 });
  });

  it('rejects uploaded videos that are not from Cloudinary or from another user folder', async () => {
    const { a } = await setup();
    const notCloudinary = await a.post('/api/exercises').send({ name: 'X', media: [{ kind: 'video', url: 'https://evil.com/v.mp4' }] });
    expect(notCloudinary.status).toBe(400);
    const otherFolder = await a.post('/api/exercises').send({
      name: 'X',
      media: [{ kind: 'video', url: 'https://res.cloudinary.com/demo/video/upload/v1/planner/other/v.mp4', publicId: 'planner/someone-else/v' }],
    });
    expect(otherFolder.status).toBe(400);
  });

  it('reports upload config; signing is 503 when Cloudinary is not configured', async () => {
    const { a } = await setup();
    const cfg = (await a.get('/api/media/config')).body;
    expect(cfg).toHaveProperty('uploads');
    if (!cfg.uploads) expect((await a.post('/api/media/sign')).status).toBe(503);
  });
});
