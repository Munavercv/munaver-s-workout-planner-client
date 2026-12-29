import { z } from 'zod';
import { ACTIVITY_LIMITS } from '../../lib/metrics.js';
import { isDateStr } from './dates.js';

export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
export const dateStr = z.string().refine(isDateStr, 'Use YYYY-MM-DD');

const upTo = (max) => z.number().min(0).max(max).nullable().optional();

/** Summary of an imported activity file (see lib/activity-file.js). */
export const activitySchema = z.object({
  format: z.enum(['fit', 'tcx', 'gpx']),
  name: z.string().trim().max(100).nullable().optional(),
  sport: z.string().trim().max(40).nullable().optional(),
  startedAt: z.iso.datetime().nullable().optional(),
  ...Object.fromEntries(Object.entries(ACTIVITY_LIMITS).map(([key, max]) => [key, upTo(max)])),
});
