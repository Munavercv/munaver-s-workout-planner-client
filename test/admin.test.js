import { describe, it, expect } from 'vitest';
import { setupTestDb, createUser, loginAgent } from './helpers.js';

setupTestDb();

async function setup() {
  const admin = await createUser({ email: 'admin@test.dev', role: 'admin', name: 'Admin' });
  const user = await createUser({ email: 'user@test.dev', name: 'User' });
  return {
    admin,
    user,
    adminAgent: await loginAgent('admin@test.dev'),
    userAgent: await loginAgent('user@test.dev'),
  };
}

describe('admin', () => {
  it('regular users get 403 on admin routes', async () => {
    const { userAgent } = await setup();
    expect((await userAgent.get('/api/admin/users')).status).toBe(403);
    expect((await userAgent.post('/api/admin/invites').send({})).status).toBe(403);
  });

  it('admin lists users without password hashes', async () => {
    const { adminAgent } = await setup();
    const res = await adminAgent.get('/api/admin/users');
    expect(res.status).toBe(200);
    expect(res.body.users).toHaveLength(2);
    expect(res.body.users[0].passwordHash).toBeUndefined();
  });

  it('admin can deactivate a user, but not themselves', async () => {
    const { admin, user, adminAgent, userAgent } = await setup();

    const res = await adminAgent.patch(`/api/admin/users/${user.id}`).send({ isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.user.isActive).toBe(false);
    expect((await userAgent.get('/api/auth/me')).status).toBe(401);

    const self = await adminAgent.patch(`/api/admin/users/${admin.id}`).send({ role: 'user' });
    expect(self.status).toBe(400);
  });

  it('admin resets a forgotten password: temp password works, old sessions end', async () => {
    const { admin, user, adminAgent, userAgent } = await setup();

    const res = await adminAgent.post(`/api/admin/users/${user.id}/reset-password`);
    expect(res.status).toBe(200);
    expect(res.body.password).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);

    expect((await userAgent.get('/api/auth/me')).status).toBe(401); // signed out everywhere
    await expect(loginAgent('user@test.dev', 'password123')).rejects.toThrow(/401/);
    const fresh = await loginAgent('user@test.dev', res.body.password);
    expect((await fresh.get('/api/auth/me')).status).toBe(200);

    expect((await adminAgent.post(`/api/admin/users/${admin.id}/reset-password`)).status).toBe(400);
    expect((await userAgent.post(`/api/admin/users/${admin.id}/reset-password`)).status).toBe(401);
  });

  it('returns 404 for unknown or malformed user ids', async () => {
    const { adminAgent } = await setup();
    expect((await adminAgent.patch('/api/admin/users/not-an-id').send({ isActive: false })).status).toBe(404);
    expect(
      (await adminAgent.patch('/api/admin/users/64b000000000000000000000').send({ isActive: false })).status,
    ).toBe(404);
  });

  it('creates, lists and deletes invites', async () => {
    const { adminAgent } = await setup();

    const created = await adminAgent.post('/api/admin/invites').send({ note: 'For Sam', expiresInDays: 3 });
    expect(created.status).toBe(201);
    expect(created.body.invite.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);

    const list = await adminAgent.get('/api/admin/invites');
    expect(list.body.invites).toHaveLength(1);

    expect((await adminAgent.delete(`/api/admin/invites/${created.body.invite.id}`)).status).toBe(204);
    expect((await adminAgent.get('/api/admin/invites')).body.invites).toHaveLength(0);
  });
});
