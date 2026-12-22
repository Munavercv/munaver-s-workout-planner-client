import { z } from 'zod';
import { User } from '../models/User.js';
import { Invite, normalizeInviteCode } from '../models/Invite.js';
import { HttpError } from '../http/errors.js';
import { clearAuthCookie, setAuthCookie } from '../utils/authToken.js';
import { isValidTimezone } from '../utils/timezone.js';

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'));
const password = z.string().min(8, 'Password must be at least 8 characters').max(128);
const timezone = z.string().refine(isValidTimezone, 'Invalid timezone');

export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  email,
  password,
  inviteCode: z.string().trim().min(1, 'Invite code is required'),
  timezone: timezone.optional(),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    timezone,
    customSessionTypes: z.array(z.string().trim().min(1).max(40)).max(30),
  })
  .partial();

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: password,
});

export async function register(req, res) {
  const { name, email, password, inviteCode, timezone } = req.body;
  const code = normalizeInviteCode(inviteCode);

  if (await User.exists({ email })) {
    throw new HttpError(409, 'An account with this email already exists');
  }

  // Claim the invite atomically so one code can't create two accounts.
  const now = new Date();
  const invite = await Invite.findOneAndUpdate(
    { code, usedAt: null, expiresAt: { $gt: now } },
    { $set: { usedAt: now } },
    { returnDocument: 'after' },
  );
  if (!invite) throw new HttpError(400, 'Invite code is invalid, used or expired');

  let user;
  try {
    user = new User({ name, email, role: 'user', timezone: timezone || 'UTC' });
    await user.setPassword(password);
    await user.save();
  } catch (err) {
    // Release the invite if account creation failed (e.g. email race).
    await Invite.updateOne({ _id: invite._id }, { $set: { usedAt: null } });
    throw err;
  }

  invite.usedBy = user._id;
  await invite.save();

  setAuthCookie(res, user);
  res.status(201).json({ user });
}

export async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');

  // Same message for unknown email and wrong password (no account enumeration).
  if (!user || !(await user.checkPassword(password))) {
    throw new HttpError(401, 'Incorrect email or password');
  }
  if (!user.isActive) throw new HttpError(403, 'This account has been deactivated');

  setAuthCookie(res, user);
  res.json({ user });
}

export function logout(req, res) {
  clearAuthCookie(res);
  res.status(204).end();
}

export function me(req, res) {
  res.json({ user: req.user });
}

export async function updateMe(req, res) {
  Object.assign(req.user, req.body);
  if (req.body.customSessionTypes) {
    req.user.customSessionTypes = [...new Set(req.body.customSessionTypes)];
  }
  await req.user.save();
  res.json({ user: req.user });
}

export async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await user.checkPassword(req.body.currentPassword))) {
    throw new HttpError(400, 'Current password is incorrect');
  }
  await user.setPassword(req.body.newPassword);
  user.revokeSessions(); // sign out other devices; this one gets a fresh cookie below
  await user.save();
  setAuthCookie(res, user);
  res.status(204).end();
}
