import { ApiError } from '../utils/ApiError.js';

/**
 * Validates parts of the request against zod schemas, e.g.
 *   validate({ body: createMonitorSchema, query: listQuery })
 *
 * On success the cleaned values (trimmed, defaults applied, unknown fields removed)
 * are stored on `req.validated.body` / `.query` / `.params`. We don't overwrite
 * `req.query` because Express 5 makes it read-only.
 * On failure it responds 400 with one entry per invalid field.
 */
export function validate(schemas) {
  return (req, res, next) => {
    req.validated ??= {};

    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(req[part] ?? {});
      if (!result.success) {
        const details = result.error.issues.map((issue) => ({
          field: issue.path.join('.') || part,
          message: issue.message,
        }));
        return next(ApiError.badRequest('Some fields are invalid', details));
      }
      req.validated[part] = result.data;
    }

    next();
  };
}
