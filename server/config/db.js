import mongoose from 'mongoose';
import { getEnv } from './env.js';

mongoose.set('strictQuery', true);

// Reuse one connection per server instance: serverless functions stay warm between
// requests, and in dev the module reloads on every edit (globalThis survives that).
const state = (globalThis.__plannerMongo ??= { promise: null });

/** Connect once and reuse. Safe to call on every request. */
export async function connectDB() {
  if (mongoose.connection.readyState === 1) return;
  if (!state.promise) {
    state.promise = mongoose
      .connect(getEnv().MONGODB_URI, { serverSelectionTimeoutMS: 10000, maxPoolSize: 10 })
      .catch((err) => {
        state.promise = null; // let the next request retry
        throw err;
      });
  }
  await state.promise;
}

export async function disconnectDB() {
  state.promise = null;
  await mongoose.disconnect();
}
