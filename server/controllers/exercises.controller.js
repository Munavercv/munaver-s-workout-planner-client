import { z } from 'zod';
import { Exercise, MEDIA_KINDS } from '../models/Exercise.js';
import { HttpError } from '../http/errors.js';
import { parseYouTubeId } from '../utils/youtube.js';
import { readableExerciseFilter, serializeExercise, timesDone } from '../services/exercises.js';
import {
  destroyVideos,
  isCloudinaryConfigured,
  signUpload,
  userFolder,
} from '../services/cloudinary.js';

const httpUrl = z
  .string()
  .trim()
  .max(500)
  .refine((u) => /^https?:\/\//i.test(u) && URL.canParse(u), 'Enter a valid http(s) link');

const mediaSchema = z
  .object({
    kind: z.enum(MEDIA_KINDS),
    url: httpUrl,
    publicId: z.string().max(200).nullable().optional(),
    title: z.string().trim().max(100).optional(),
  })
  .refine((m) => m.kind !== 'youtube' || parseYouTubeId(m.url), {
    message: "That doesn't look like a YouTube video link",
    path: ['url'],
  });

export const exerciseSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  description: z.string().trim().max(1000).optional(),
  cues: z.string().trim().max(1000).optional(),
  media: z.array(mediaSchema).max(5).default([]),
  shared: z.boolean().optional(),
});

export const updateExerciseSchema = exerciseSchema.partial();

export const listQuery = z.object({ q: z.string().trim().max(100).optional() });

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Uploaded videos must live in the user's own Cloudinary folder; keep publicIds
 * that were already on this exercise (e.g. admin editing). Links/YouTube never carry one.
 */
function cleanMedia(media, user, existing = []) {
  const known = new Set(existing.map((m) => m.publicId).filter(Boolean));
  const ownPrefix = `${userFolder(user.id)}/`;
  return media.map((m) => {
    if (m.kind !== 'video') return { ...m, publicId: null };
    let host;
    try {
      host = new URL(m.url).hostname;
    } catch {
      host = '';
    }
    if (host !== 'res.cloudinary.com') throw new HttpError(400, 'Uploaded videos must come from the upload button');
    const publicId = m.publicId || null;
    if (publicId && !publicId.startsWith(ownPrefix) && !known.has(publicId)) {
      throw new HttpError(400, 'Invalid video upload');
    }
    return { ...m, publicId };
  });
}

async function findOwn(user, id) {
  const ex = await Exercise.findOne({ _id: id, owner: user._id });
  if (!ex) throw new HttpError(404, 'Not found');
  return ex;
}

export async function list(req, res) {
  const { q } = req.validatedQuery;
  const filter = readableExerciseFilter(req.user);
  if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };
  const [exercises, counts] = await Promise.all([
    Exercise.find(filter).collation({ locale: 'en' }).sort({ name: 1 }).limit(500),
    timesDone(req.user),
  ]);
  res.json({
    exercises: exercises.map((ex) => ({ ...serializeExercise(ex, req.user), timesDone: counts.get(ex.id) ?? 0 })),
  });
}

export async function get(req, res) {
  const ex = await Exercise.findOne({ _id: req.params.id, ...readableExerciseFilter(req.user) });
  if (!ex) throw new HttpError(404, 'Not found');
  res.json({ exercise: serializeExercise(ex, req.user) });
}

export async function create(req, res) {
  const { shared, media, ...rest } = req.body;
  const ex = await Exercise.create({
    ...rest,
    owner: req.user._id,
    media: cleanMedia(media, req.user),
    shared: req.user.role === 'admin' ? Boolean(shared) : false,
  });
  res.status(201).json({ exercise: serializeExercise(ex, req.user) });
}

export async function update(req, res) {
  const ex = await findOwn(req.user, req.params.id);
  const { shared, media, ...rest } = req.body;
  Object.assign(ex, rest);
  if (shared !== undefined && req.user.role === 'admin') ex.shared = shared;

  let removed = [];
  if (media !== undefined) {
    const next = cleanMedia(media, req.user, ex.media);
    const keep = new Set(next.map((m) => m.publicId).filter(Boolean));
    removed = ex.media.map((m) => m.publicId).filter((id) => id && !keep.has(id));
    ex.media = next;
  }
  await ex.save();
  await destroyVideos(removed);
  res.json({ exercise: serializeExercise(ex, req.user) });
}

export async function remove(req, res) {
  const ex = await findOwn(req.user, req.params.id);
  await ex.deleteOne();
  await destroyVideos(ex.media.map((m) => m.publicId));
  res.status(204).end(); // plan items keep their name; the dangling link is ignored
}

/** Copy a shared (or own) exercise into the user's library so they can edit it. */
export async function copy(req, res) {
  const src = await Exercise.findOne({ _id: req.params.id, ...readableExerciseFilter(req.user) });
  if (!src) throw new HttpError(404, 'Not found');
  const ex = await Exercise.create({
    owner: req.user._id,
    name: src.name,
    description: src.description,
    cues: src.cues,
    // The copy points at the same video but doesn't own it (never deletes the original).
    media: src.media.map(({ kind, url, title }) => ({ kind, url, title, publicId: null })),
  });
  res.status(201).json({ exercise: serializeExercise(ex, req.user) });
}

export function signMediaUpload(req, res) {
  if (!isCloudinaryConfigured()) {
    throw new HttpError(503, 'Video uploads are not configured on the server');
  }
  res.json(signUpload(req.user.id));
}

export function mediaConfig(req, res) {
  res.json({ uploads: isCloudinaryConfigured(), maxUploadMb: 100 });
}
