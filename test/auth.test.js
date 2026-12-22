import { describe, it, expect } from 'vitest';
import { request } from './request.js';
import { app, setupTestDb, createUser, createInvite, loginAgent } from './helpers.js';
import { User } from '../server/models/User.js';
import { Invite } from '../server/models/Invite.js';

setupTestDb();

describe('auth', () => {
  it('logs in, returns the user without password hash, and sets an httpOnly cookie', async () => {
    await createUser({ email: 'a@test.dev' });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: '  A@Test.dev ', password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('a@test.dev');
    expect(res.body.user.passwordHash).toBeUndefined();
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/planner_token=/);
    expect(cookie).toMatch(/HttpOnly/i);
  });

  it('rejects wrong password and unknown email with the same message', async () => {
    await createUser({ email: 'a@test.dev' });
    const wrong = await request(app).post('/api/auth/login').send({ email: 'a@test.dev', password: 'nope-nope' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'x@test.dev', password: 'nope-nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error).toBe(unknown.body.error);
  });

  it('GET /me requires a session and returns the current user', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);

    await createUser({ email: 'a@test.dev', name: 'Alice' });
    const agent = await loginAgent('a@test.dev');
    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe('Alice');
  });

  it('logout clears the session', async () => {
    await createUser({ email: 'a@test.dev' });
    const agent = await loginAgent('a@test.dev');
    expect((await agent.post('/api/auth/logout')).status).toBe(204);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('a deactivated user loses access immediately', async () => {
    const user = await createUser({ email: 'a@test.dev' });
    const agent = await loginAgent('a@test.dev');
    await User.updateOne({ _id: user._id }, { isActive: false });
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('PATCH /me updates name, timezone and custom session types; rejects bad timezone', async () => {
    await createUser({ email: 'a@test.dev' });
    const agent = await loginAgent('a@test.dev');

    const ok = await agent.patch('/api/auth/me').send({
      name: 'New Name',
      timezone: 'Asia/Kolkata',
      customSessionTypes: ['Swimming', 'Swimming', 'Yoga'],
    });
    expect(ok.status).toBe(200);
    expect(ok.body.user).toMatchObject({ name: 'New Name', timezone: 'Asia/Kolkata' });
    expect(ok.body.user.customSessionTypes).toEqual(['Swimming', 'Yoga']);

    const bad = await agent.patch('/api/auth/me').send({ timezone: 'Mars/Olympus' });
    expect(bad.status).toBe(400);
  });

  it('changes password with the correct current password', async () => {
    await createUser({ email: 'a@test.dev' });
    const agent = await loginAgent('a@test.dev');

    const wrong = await agent.post('/api/auth/me/password').send({ currentPassword: 'x', newPassword: 'newpass123' });
    expect(wrong.status).toBe(400);

    const otherDevice = await loginAgent('a@test.dev');
    const ok = await agent.post('/api/auth/me/password').send({ currentPassword: 'password123', newPassword: 'newpass123' });
    expect(ok.status).toBe(204);
    expect((await agent.get('/api/auth/me')).status).toBe(200); // this device keeps working
    expect((await otherDevice.get('/api/auth/me')).status).toBe(401); // other sessions end
    expect((await agent.get('/api/auth/me')).body.user.tokenVersion).toBeUndefined();
    await loginAgent('a@test.dev', 'newpass123');
  });
});

describe('register (invite only)', () => {
  const body = (inviteCode, extra = {}) => ({
    name: 'Friend',
    email: 'friend@test.dev',
    password: 'password123',
    inviteCode,
    timezone: 'Europe/London',
    ...extra,
  });

  it('registers with a valid invite as a regular user and marks the invite used', async () => {
    const admin = await createUser({ email: 'admin@test.dev', role: 'admin' });
    const invite = await createInvite(admin._id);

    // Lowercase + no dash still works.
    const res = await request(app).post('/api/auth/register').send(body(invite.code.replace('-', '').toLowerCase()));
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'friend@test.dev', role: 'user', timezone: 'Europe/London' });
    expect(res.headers['set-cookie'][0]).toMatch(/planner_token=/);

    const used = await Invite.findById(invite._id);
    expect(used.usedAt).toBeTruthy();
    expect(used.usedBy.toString()).toBe(res.body.user.id);
  });

  it('cannot be used to become admin', async () => {
    const admin = await createUser({ email: 'admin@test.dev', role: 'admin' });
    const invite = await createInvite(admin._id);
    const res = await request(app).post('/api/auth/register').send(body(invite.code, { role: 'admin' }));
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user');
  });

  it('rejects missing, used and expired invites', async () => {
    const admin = await createUser({ email: 'admin@test.dev', role: 'admin' });
    const used = await createInvite(admin._id, { usedAt: new Date() });
    const expired = await createInvite(admin._id, { expiresAt: new Date(Date.now() - 1000) });

    expect((await request(app).post('/api/auth/register').send(body('NOPE-NOPE'))).status).toBe(400);
    expect((await request(app).post('/api/auth/register').send(body(used.code))).status).toBe(400);
    expect((await request(app).post('/api/auth/register').send(body(expired.code))).status).toBe(400);
  });

  it('one invite cannot create two accounts', async () => {
    const admin = await createUser({ email: 'admin@test.dev', role: 'admin' });
    const invite = await createInvite(admin._id);
    expect((await request(app).post('/api/auth/register').send(body(invite.code))).status).toBe(201);
    const second = await request(app)
      .post('/api/auth/register')
      .send(body(invite.code, { email: 'other@test.dev' }));
    expect(second.status).toBe(400);
  });

  it('rejects a duplicate email without burning the invite', async () => {
    const admin = await createUser({ email: 'admin@test.dev', role: 'admin' });
    await createUser({ email: 'friend@test.dev' });
    const invite = await createInvite(admin._id);

    const res = await request(app).post('/api/auth/register').send(body(invite.code));
    expect(res.status).toBe(409);
    expect((await Invite.findById(invite._id)).usedAt).toBeNull();
  });

  it('validates input', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: '', email: 'bad', password: 'short', inviteCode: '' });
    expect(res.status).toBe(400);
    const paths = res.body.details.map((d) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['name', 'email', 'password', 'inviteCode']));
  });
});
