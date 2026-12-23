import { z } from 'zod';
import { Plan } from '../models/Plan.js';
import { HttpError } from '../http/errors.js';
import { objectId } from '../utils/schemas.js';
import {
  activatePlan,
  cloneDaysWithoutIds,
  normalizeDays,
} from '../services/plans.js';
import { archiveSchedule } from '../services/schedule.js';
import { sanitizeExerciseRefs } from '../services/exercises.js';

const nullableInt = (min, max) => z.number().int().min(min).max(max).nullable().optional();

const itemSchema = z.object({
  _id: objectId.optional(),
  exercise: objectId.nullable().optional(),
  name: z.string().trim().min(1, 'Item name is required').max(100),
  sets: nullableInt(1, 100),
  reps: z.string().trim().max(20).optional(),
  weight: z.string().trim().max(20).optional(),
  durationSec: nullableInt(0, 86400),
  distance: z.number().min(0).max(1000).nullable().optional(),
  distanceUnit: z.enum(['km', 'mi', 'm']).optional(),
  restSec: nullableInt(0, 3600),
  notes: z.string().trim().max(300).optional(),
});

export const sessionSchema = z.object({
  _id: objectId.optional(),
  type: z.string().trim().min(1, 'Session type is required').max(40),
  title: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional(),
  items: z.array(itemSchema).max(50).default([]),
});

const daySchema = z.object({
  weekday: z.number().int().min(0).max(6),
  sessions: z.array(sessionSchema).max(10).default([]),
});

export const createPlanSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  description: z.string().trim().max(300).optional(),
  days: z.array(daySchema).max(7).optional(),
  isTemplate: z.boolean().optional(),
});

export const updatePlanSchema = createPlanSchema.partial();

const findOwn = async (user, id) => {
  const plan = await Plan.findOne({ _id: id, owner: user._id });
  if (!plan) throw new HttpError(404, 'Not found'); // 404, not 403: don't reveal others' plans
  return plan;
};

export async function listPlans(req, res) {
  const plans = await Plan.find({ owner: req.user._id }).sort({ isActive: -1, updatedAt: -1 });
  res.json({ plans });
}

export async function getPlan(req, res) {
  res.json({ plan: await findOwn(req.user, req.params.id) });
}

export async function createPlan(req, res) {
  const { name, description, days, isTemplate } = req.body;
  const plan = new Plan({
    owner: req.user._id,
    name,
    description,
    days: await sanitizeExerciseRefs(req.user, normalizeDays(days)),
    isTemplate: req.user.role === 'admin' ? Boolean(isTemplate) : false,
  });
  await plan.save();

  // First plan becomes active automatically.
  const hasActive = await Plan.exists({ owner: req.user._id, isActive: true });
  const result = hasActive ? plan : await activatePlan(req.user, plan._id);
  res.status(201).json({ plan: result });
}

export async function updatePlan(req, res) {
  const plan = await findOwn(req.user, req.params.id);
  const { name, description, days, isTemplate } = req.body;
  if (name !== undefined) plan.name = name;
  if (description !== undefined) plan.description = description;
  if (days !== undefined) {
    if (plan.isActive) await archiveSchedule(req.user);
    plan.days = await sanitizeExerciseRefs(req.user, normalizeDays(days));
  }
  if (isTemplate !== undefined && req.user.role === 'admin') plan.isTemplate = isTemplate;
  await plan.save();
  res.json({ plan });
}

export async function deletePlan(req, res) {
  const plan = await findOwn(req.user, req.params.id);
  if (plan.isActive) await archiveSchedule(req.user);
  await plan.deleteOne();
  res.status(204).end(); // logs keep their snapshots, so history survives
}

export async function activate(req, res) {
  const plan = await findOwn(req.user, req.params.id);
  // Already active: keep its original start date.
  res.json({ plan: plan.isActive ? plan : await activatePlan(req.user, req.params.id) });
}

export async function deactivate(req, res) {
  const plan = await findOwn(req.user, req.params.id);
  if (plan.isActive) await archiveSchedule(req.user);
  plan.isActive = false;
  await plan.save();
  res.json({ plan });
}

export async function duplicate(req, res) {
  const source = await findOwn(req.user, req.params.id);
  const copy = await Plan.create({
    owner: req.user._id,
    name: `${source.name} (copy)`.slice(0, 80),
    description: source.description,
    days: cloneDaysWithoutIds(source.toObject().days),
  });
  res.status(201).json({ plan: copy });
}

// ---- Templates (admin plans offered to everyone) ----

export async function listTemplates(req, res) {
  const templates = await Plan.find({ isTemplate: true }).sort({ name: 1 }).populate('owner', 'name');
  res.json({
    templates: templates.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      author: t.owner?.name ?? null,
      days: t.days,
    })),
  });
}

export async function copyTemplate(req, res) {
  const template = await Plan.findOne({ _id: req.params.id, isTemplate: true });
  if (!template) throw new HttpError(404, 'Not found');

  const days = await sanitizeExerciseRefs(req.user, cloneDaysWithoutIds(template.toObject().days));
  const plan = await Plan.create({
    owner: req.user._id,
    name: template.name,
    description: template.description,
    days,
  });
  const hasActive = await Plan.exists({ owner: req.user._id, isActive: true });
  res.status(201).json({ plan: hasActive ? plan : await activatePlan(req.user, plan._id) });
}
