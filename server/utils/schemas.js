import { z } from 'zod';
import { isDateStr } from './dates.js';

export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
export const dateStr = z.string().refine(isDateStr, 'Use YYYY-MM-DD');
