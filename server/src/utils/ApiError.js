/**
 * An error we expect and want to show to the client, e.g. "monitor not found".
 * The error handler turns it into `{ error: { code, message, details } }` with the
 * given HTTP status. Any other thrown error is treated as an unexpected 500.
 */
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message, details, code = 'VALIDATION_ERROR') {
    return new ApiError(400, code, message, details);
  }

  static unauthorized(message = 'Please log in to continue', code = 'UNAUTHORIZED') {
    return new ApiError(401, code, message);
  }

  static forbidden(message, code = 'FORBIDDEN') {
    return new ApiError(403, code, message);
  }

  static notFound(message = 'Resource not found') {
    return new ApiError(404, 'NOT_FOUND', message);
  }

  static conflict(message, code = 'CONFLICT') {
    return new ApiError(409, code, message);
  }
}
