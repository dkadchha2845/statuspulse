import { z } from 'zod';

/** Email: trimmed and lower-cased before checking the format. */
export const emailSchema = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address'));

/** Cursor pagination used by list endpoints: ?limit=20&before=<ISO date>. */
export const paginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  before: z.coerce.date({ error: 'before must be a valid date' }).optional(),
});
