import api from './client.js';

// A 401 from these calls means "not logged in" / "wrong password", not an
// expired session, so they opt out of the global 401 handler.
const authConfig = { skipAuthRedirect: true };

export async function getCurrentUser({ signal } = {}) {
  const res = await api.get('/auth/me', { ...authConfig, signal });
  return res.data.data.user;
}

export async function login(credentials) {
  const res = await api.post('/auth/login', credentials, authConfig);
  return res.data.data.user;
}

export async function register(details) {
  const res = await api.post('/auth/register', details, authConfig);
  return res.data.data.user;
}

export async function logout() {
  await api.post('/auth/logout', null, authConfig);
}
