import crypto from 'node:crypto';
import { z } from 'zod';
import { User, ROLES } from '../models/User.js';
import { Invite, generateInviteCode } from '../models/Invite.js';
import { Plan } from '../models/Plan.js';
import { Break } from '../models/Break.js';
import { SessionChange } from '../models/SessionChange.js';
import { PastSchedule } from '../models/PastSchedule.js';
import { WorkoutLog } from '../models/WorkoutLog.js';
import { Exercise } from '../models/Exercise.js';
import { HttpError } from '../http/errors.js';
import { destroyVideos } from '../services/cloudinary.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export const updateUserSchema = z
  .object({ isActive: z.boolean(), role: z.enum(ROLES) })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const createInviteSchema = z.object({
  note: z.string().trim().max(80).optional(),
  expiresInDays: z.number().int().min(1).max(90).default(7),
});

export async function listUsers(req, res) {
  const users = await User.find().sort({ createdAt: 1 });
  res.json({ users });
}

export async function updateUser(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'Not found');

  // Prevent the admin from locking themselves out.
  if (user._id.equals(req.user._id)) {
    throw new HttpError(400, "You can't change your own role or status");
  }

  Object.assign(user, req.body);
  await user.save();
  res.json({ user });
}

// Readable temporary password, e.g. "K7QF-2MXP-RW9D" (no 0/O/1/I/L).
const TEMP_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function tempPassword() {
  const chars = Array.from(crypto.randomBytes(12), (b) => TEMP_ALPHABET[b % TEMP_ALPHABET.length]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}

/**
 * Set a one-time temporary password for a user who forgot theirs, and sign them
 * out everywhere. The admin passes it on; the user changes it in Settings.
 */
export async function resetPassword(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'Not found');
  if (user._id.equals(req.user._id)) {
    throw new HttpError(400, 'Change your own password in Settings');
  }
  const password = tempPassword();
  await user.setPassword(password);
  user.revokeSessions();
  await user.save();
  res.json({ password });
}

/** Delete a user and everything they own (plans, logs, exercises + uploaded videos). */
export async function deleteUser(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'Not found');
  if (user._id.equals(req.user._id)) throw new HttpError(400, "You can't delete your own account");

  const exercises = await Exercise.find({ owner: user._id }).select('media').lean();
  await Promise.all([
    Plan.deleteMany({ owner: user._id }),
    PastSchedule.deleteMany({ user: user._id }),
    SessionChange.deleteMany({ user: user._id }),
    Break.deleteMany({ user: user._id }),
    WorkoutLog.deleteMany({ user: user._id }),
    Exercise.deleteMany({ owner: user._id }),
    Invite.deleteMany({ createdBy: user._id, usedAt: null }),
  ]);
  await user.deleteOne();
  await destroyVideos(exercises.flatMap((e) => e.media.map((m) => m.publicId)));
  res.status(204).end();
}

export async function listInvites(req, res) {
  const invites = await Invite.find()
    .sort({ createdAt: -1 })
    .populate('usedBy', 'name email')
    .limit(100);
  res.json({ invites });
}

export async function createInvite(req, res) {
  const { note, expiresInDays } = req.body;

  // Retry on the (very unlikely) chance of a code collision.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const invite = await Invite.create({
        code: generateInviteCode(),
        note,
        createdBy: req.user._id,
        expiresAt: new Date(Date.now() + expiresInDays * DAY_MS),
      });
      return res.status(201).json({ invite });
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }
  throw new HttpError(500, 'Could not generate an invite code');
}

export async function deleteInvite(req, res) {
  const result = await Invite.deleteOne({ _id: req.params.id, usedAt: null });
  if (result.deletedCount === 0) throw new HttpError(404, 'Not found or already used');
  res.status(204).end();
}
