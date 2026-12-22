import { describe, it, expect } from 'vitest';
import { request } from './request.js';
import { app } from './helpers.js';

describe('GET /api/health', () => {
  it('returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('returns JSON 404 for unknown routes and wrong methods', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Not found');
    expect((await request(app).delete('/api/health')).status).toBe(404);
  });
});
