import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { AUTH_COOKIE, readUserIdFromToken } from '../utils/authCookie.js';

/**
 * Protects a route: reads the login cookie, verifies the JWT and loads the user
 * into `req.user`. Responds 401 if any step fails (including a deleted user).
 */
export async function requireAuth(req, res, next) {
  const userId = readUserIdFromToken(req.cookies?.[AUTH_COOKIE]);
  if (!userId) throw ApiError.unauthorized();

  const user = await User.findById(userId);
  if (!user) throw ApiError.unauthorized();

  req.user = user;
  next();
}
