import jwt from 'jsonwebtoken';
import { env, isProduction } from '../config/env.js';

export const AUTH_COOKIE = 'sp_token';

const cookieOptions = {
  httpOnly: true, // not readable from JavaScript → safe from XSS token theft
  sameSite: 'lax', // not sent on cross-site POSTs → basic CSRF protection
  secure: isProduction, // HTTPS only in production
  path: '/',
};

/** Signs a JWT for the user and stores it in an httpOnly cookie. */
export function setAuthCookie(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, env.JWT_SECRET, {
    expiresIn: `${env.JWT_EXPIRES_DAYS}d`,
  });
  res.cookie(AUTH_COOKIE, token, {
    ...cookieOptions,
    maxAge: env.JWT_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE, cookieOptions);
}

/** Returns the user id from a token, or null if it is missing, invalid or expired. */
export function readUserIdFromToken(token) {
  if (!token) return null;
  try {
    return jwt.verify(token, env.JWT_SECRET).sub;
  } catch {
    return null;
  }
}
