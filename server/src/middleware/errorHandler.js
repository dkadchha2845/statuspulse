import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';
import { isProduction, isTest } from '../config/env.js';

/**
 * Convert errors we know about (from our code, Mongoose, MongoDB or Express's JSON
 * parser) into an ApiError so every error response has the same shape.
 */
function normalizeError(err) {
  if (err instanceof ApiError) return err;

  // Malformed JSON body, or body too large (thrown by express.json()).
  if (err.type === 'entity.parse.failed') {
    return new ApiError(400, 'INVALID_JSON', 'Request body is not valid JSON');
  }
  if (err.type === 'entity.too.large') {
    return new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }

  // e.g. findById('not-an-id')
  if (err instanceof mongoose.Error.CastError) {
    return new ApiError(400, 'INVALID_ID', `Invalid value for ${err.path}`);
  }

  // Schema-level validation (a safety net; requests are validated with zod first).
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return ApiError.badRequest('Invalid data', details);
  }

  // Unique index violation (e.g. two requests racing to register the same email).
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern ?? {})[0] ?? 'field';
    return ApiError.conflict(`That ${field} is already in use`, 'DUPLICATE_KEY');
  }

  return null;
}

// Express recognises an error handler by its 4 arguments, so `_next` must stay
// even though it is unused.
export function errorHandler(err, req, res, _next) {
  const known = normalizeError(err);

  if (known) {
    return res.status(known.status).json({
      error: { code: known.code, message: known.message, details: known.details },
    });
  }

  // Unexpected: log the full error on the server, but never leak internals to clients.
  if (!isTest) console.error(err);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: isProduction ? 'Something went wrong' : err.message,
    },
  });
}
