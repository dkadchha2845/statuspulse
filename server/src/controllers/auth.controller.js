import * as authService from '../services/auth.service.js';
import { clearAuthCookie, setAuthCookie } from '../utils/authCookie.js';

export async function register(req, res) {
  const user = await authService.registerUser(req.validated.body);
  setAuthCookie(res, user.id);
  res.status(201).json({ data: { user } });
}

export async function login(req, res) {
  const user = await authService.loginUser(req.validated.body);
  setAuthCookie(res, user.id);
  res.json({ data: { user } });
}

export function logout(req, res) {
  clearAuthCookie(res);
  res.status(204).end();
}

export function me(req, res) {
  res.json({ data: { user: req.user } });
}
