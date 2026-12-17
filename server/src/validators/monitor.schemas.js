import { z } from 'zod';
import {
  DEFAULT_INTERVAL_MINUTES,
  DEFAULT_TIMEOUT_MS,
  HTTP_METHODS,
  INTERVAL_OPTIONS,
  TIMEOUT_MAX_MS,
  TIMEOUT_MIN_MS,
} from '../constants/monitor.js';
import { paginationQuery } from './common.js';

// Field rules without defaults, shared by create (defaults added) and update (all optional).
const fields = {
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(1, 'Name is required')
    .max(60, 'Name must be at most 60 characters'),
  url: z
    .string({ error: 'URL is required' })
    .trim()
    .max(2048, 'URL is too long')
    .pipe(z.url({ protocol: /^https?$/, error: 'Enter a valid http:// or https:// URL' })),
  method: z.enum(HTTP_METHODS, { error: `Method must be one of ${HTTP_METHODS.join(', ')}` }),
  intervalMinutes: z.literal(INTERVAL_OPTIONS, {
    error: `Interval must be one of ${INTERVAL_OPTIONS.join(', ')} minutes`,
  }),
  timeoutMs: z
    .number({ error: 'Timeout must be a number' })
    .int()
    .min(TIMEOUT_MIN_MS, `Timeout must be at least ${TIMEOUT_MIN_MS} ms`)
    .max(TIMEOUT_MAX_MS, `Timeout must be at most ${TIMEOUT_MAX_MS} ms`),
  expectedStatus: z
    .number({ error: 'Expected status must be a number' })
    .int()
    .min(100, 'Expected status must be between 100 and 599')
    .max(599, 'Expected status must be between 100 and 599')
    .nullable(),
};

// Unknown fields (e.g. owner, status) are stripped, so clients cannot set them.
export const createMonitorSchema = z.object({
  name: fields.name,
  url: fields.url,
  method: fields.method.default('GET'),
  intervalMinutes: fields.intervalMinutes.default(DEFAULT_INTERVAL_MINUTES),
  timeoutMs: fields.timeoutMs.default(DEFAULT_TIMEOUT_MS),
  expectedStatus: fields.expectedStatus.default(null),
});

export const updateMonitorSchema = z
  .object(fields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Provide at least one field to update');

export const checksQuerySchema = paginationQuery;

export const statsQuerySchema = z.object({
  range: z.enum(['24h', '7d', '30d'], { error: 'range must be 24h, 7d or 30d' }).default('24h'),
});
