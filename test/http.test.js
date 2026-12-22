import { describe, it, expect, vi, afterEach } from 'vitest';
import { request } from './request.js';
import { app, setupTestDb, createUser } from './helpers.js';
import { hit } from '../server/http/rateLimit.js';
import { RateLimit } from '../server/models/RateLimit.js';

setupTestDb();

describe('request handling', () => {
  it('rejects malformed JSON with 400', async () => {
    const res = await app(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{"email":',
      }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Invalid JSON');
  });

  it('rejects bodies over 1 MB with 413', async () => {
    await createUser({ email: 'a@test.dev' });
    const res = await request(app).post('/api/auth/login').send({ email: 'a@test.dev', password: 'x'.repeat(1024 * 1024) });
    expect(res.status).toBe(413);
  });

  it('checks auth before validating (401, not 400, for a bad id when signed out)', async () => {
    expect((await request(app).get('/api/days/not-a-date')).status).toBe(401);
  });

  it('logout expires the cookie', async () => {
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(204);
    expect(res.headers['set-cookie'][0]).toMatch(/^planner_token=; Path=\/; Expires=Thu, 01 Jan 1970/);
  });
});

describe('rate limiting (stored in MongoDB)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('counts hits per key and window', async () => {
    const t = Date.UTC(2026, 0, 1, 10, 0, 0);
    expect((await hit('k', 60_000, t)).count).toBe(1);
    expect((await hit('k', 60_000, t + 1000)).count).toBe(2);
    expect((await hit('other', 60_000, t)).count).toBe(1);
    const next = await hit('k', 60_000, t + 60_000); // new window
    expect(next.count).toBe(1);
    expect(next.resetAt.getTime()).toBe(t + 120_000);
    expect(await RateLimit.countDocuments()).toBe(3);
  });

  it('survives concurrent first hits', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => hit('race', 60_000)));
    expect(results.map((r) => r.count).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('returns 429 with Retry-After after 20 sign-in attempts from one IP', async () => {
    vi.stubEnv('RATE_LIMIT_IN_TESTS', '1');
    const attempt = (ip) =>
      request(app).post('/api/auth/login').set('x-forwarded-for', `${ip}, 10.0.0.1`).send({ email: 'x@test.dev', password: 'nope-nope' });

    for (let i = 0; i < 20; i++) expect((await attempt('1.2.3.4')).status).toBe(401);
    const blocked = await attempt('1.2.3.4');
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect((await attempt('5.6.7.8')).status).toBe(401); // other IPs unaffected
  });
});
