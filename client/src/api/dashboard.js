import api from './client.js';

export async function getDashboardSummary({ signal } = {}) {
  const res = await api.get('/dashboard/summary', { signal });
  return res.data.data;
}
