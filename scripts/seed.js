/**
 * Create (or promote) the first admin from ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD.
 * Safe to re-run: an existing account is made admin and re-activated;
 * its password is only changed when RESET_ADMIN_PASSWORD=true.
 *
 *   npm run seed                      (uses .env)
 *   node --env-file=.env.production scripts/seed.js   (e.g. against Atlas)
 */
import { getEnv } from '../server/config/env.js';
import { connectDB, disconnectDB } from '../server/config/db.js';
import { User } from '../server/models/User.js';

async function seed() {
  const env = getEnv();
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) in .env first');
  }

  await connectDB();
  await User.init(); // make sure indexes (unique email) exist

  const email = env.ADMIN_EMAIL.toLowerCase();
  let user = await User.findOne({ email }).select('+passwordHash');

  if (!user) {
    user = new User({ name: env.ADMIN_NAME, email, role: 'admin' });
    await user.setPassword(env.ADMIN_PASSWORD);
    await user.save();
    console.log(`Created admin ${email}`);
  } else {
    user.role = 'admin';
    user.isActive = true;
    if (process.env.RESET_ADMIN_PASSWORD === 'true') {
      await user.setPassword(env.ADMIN_PASSWORD);
      user.revokeSessions();
      console.log('Admin password reset (signed out everywhere)');
    }
    await user.save();
    console.log(`Admin ${email} already existed; ensured role=admin and active`);
  }
}

seed()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
