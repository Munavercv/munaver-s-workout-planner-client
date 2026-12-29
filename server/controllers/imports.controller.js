import { z } from 'zod';
import { activitySchema, dateStr } from '../utils/schemas.js';
import { previewImport } from '../services/imports.js';

export const previewSchema = z.object({
  activities: z
    .array(
      activitySchema.pick({ startedAt: true, sport: true, distanceM: true, movingSec: true }).extend({
        key: z.string().min(1).max(40),
        date: dateStr.nullable().optional(), // chosen by the user when the file has none
      }),
    )
    .min(1)
    .max(2000),
});

export async function preview(req, res) {
  res.json(await previewImport(req.user, req.body.activities));
}
