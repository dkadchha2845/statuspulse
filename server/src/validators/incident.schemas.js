import { z } from 'zod';
import { paginationQuery } from './common.js';

export const listIncidentsQuerySchema = paginationQuery.extend({
  status: z
    .enum(['open', 'resolved', 'all'], { error: 'status must be open, resolved or all' })
    .default('all'),
  monitorId: z
    .string()
    .regex(/^[a-f\d]{24}$/i, 'monitorId must be a valid id')
    .optional(),
});
