import { z } from 'zod';

/**
 * All configuration comes from environment variables. They are validated once at
 * startup so a missing or malformed value fails fast with a clear message,
 * instead of causing a confusing error later.
 */
const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(5050),
    MONGODB_URI: z.string().trim().optional(),
    JWT_SECRET: z
      .string({ error: 'JWT_SECRET is required' })
      .min(16, 'JWT_SECRET must be at least 16 characters'),
    JWT_EXPIRES_DAYS: z.coerce.number().int().min(1).max(30).default(7),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
    // Number of reverse proxies in front of the app (Render = 1). Needed so
    // rate limiting sees the real client IP instead of the proxy's.
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),

    SCHEDULER_ENABLED: z.stringbool().default(true),
    SCHEDULER_TICK_MS: z.coerce.number().int().min(1000).default(15_000),
    CHECK_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(5),
    CHECK_RETENTION_DAYS: z.coerce.number().int().min(1).default(30),
    MAX_MONITORS_PER_USER: z.coerce.number().int().min(1).default(20),
    // Allow monitoring localhost / private-network URLs. Keep false in production
    // so the checker cannot be used to probe the server's internal network (SSRF).
    ALLOW_PRIVATE_TARGETS: z.stringbool().default(false),
    // Serve the built React app (client/dist) from this server, so the whole product
    // runs as one web service. Off in development, where Vite serves the client.
    SERVE_CLIENT: z.stringbool().default(false),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'test' && !env.MONGODB_URI) {
      ctx.addIssue({ code: 'custom', path: ['MONGODB_URI'], message: 'MONGODB_URI is required' });
    }
    if (env.NODE_ENV === 'production' && env.JWT_SECRET.length < 32) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET must be at least 32 characters in production',
      });
    }
  });

function loadEnv() {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    console.error(`Invalid environment configuration:\n${problems}\n\nSee server/.env.example`);
    process.exit(1);
  }
  return Object.freeze(result.data);
}

export const env = loadEnv();
export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
