import { ApiError } from '../utils/ApiError.js';

const OBJECT_ID = /^[a-f\d]{24}$/i;

/**
 * For `router.param('id', validateObjectId)`: rejects ids that are not valid
 * MongoDB ObjectIds with 400 INVALID_ID before any database query runs.
 */
export function validateObjectId(req, res, next, value) {
  if (!OBJECT_ID.test(value)) {
    return next(new ApiError(400, 'INVALID_ID', 'Invalid id'));
  }
  next();
}
