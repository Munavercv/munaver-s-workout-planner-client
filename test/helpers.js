import { afterAll, afterEach, beforeAll } from 'vitest';
import mongoose from 'mongoose';
import { request } from './request.js';
import { handleApiRequest } from '../server/http/handler.js';
import { User } from '../server/models/User.js';
import { Invite, generateInviteCode } from '../server/models/Invite.js';
import '../server/models/RateLimit.js';

/**
 * Connect the current test file to a throwaway database: TEST_MONGODB_URI,
 * by default the local Docker MongoDB's `planner_test` (dropped afterwards).
 * The database name must contain "test" so real data can never be wiped.
 */
export function setupTestDb() {
  beforeAll(async () => {
    await mongoose.connect(process.env.TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    if (!/test/i.test(mongoose.connection.name)) {
      throw new Error(`Refusing to run tests against non-test database "${mongoose.connection.name}"`);
    }
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  });
  afterEach(async () => {
    const { collections } = mongoose.connection;
    await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
  });
  afterAll(async () => {
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}

/** The API handler; pass it to request() like an Express app to supertest. */
export const app = handleApiRequest;

export async function createUser({
  name = 'Test User',
  email = 'user@test.dev',
  password = 'password123',
  role = 'user',
  isActive = true,
} = {}) {
  const user = new User({ name, email, role, isActive });
  await user.setPassword(password);
  await user.save();
  return user;
}

/** Log in and return an agent that keeps the auth cookie. */
export async function loginAgent(email, password = 'password123') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${res.body.error}`);
  return agent;
}

export async function createInvite(createdBy, overrides = {}) {
  return Invite.create({
    code: generateInviteCode(),
    createdBy,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    ...overrides,
  });
}
