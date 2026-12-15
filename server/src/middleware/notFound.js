import { ApiError } from '../utils/ApiError.js';

/** Runs when no route matched: forward a 404 to the error handler. */
export function notFound(req, res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}
