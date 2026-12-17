import api from './client.js';

export async function listMonitors({ signal } = {}) {
  const res = await api.get('/monitors', { signal });
  return res.data.data;
}

export async function getMonitor(id, { signal } = {}) {
  const res = await api.get(`/monitors/${id}`, { signal });
  return res.data.data;
}

export async function createMonitor(values) {
  const res = await api.post('/monitors', values);
  return res.data.data;
}

export async function updateMonitor(id, values) {
  const res = await api.patch(`/monitors/${id}`, values);
  return res.data.data;
}

export async function deleteMonitor(id) {
  await api.delete(`/monitors/${id}`);
}

export async function pauseMonitor(id) {
  const res = await api.post(`/monitors/${id}/pause`);
  return res.data.data;
}

export async function resumeMonitor(id) {
  const res = await api.post(`/monitors/${id}/resume`);
  return res.data.data;
}

/** Runs a check right away. Returns `{ check, monitor }`. */
export async function checkMonitorNow(id) {
  const res = await api.post(`/monitors/${id}/check`);
  return res.data.data;
}

/** Returns `{ items, nextCursor }`; pass nextCursor as `before` for older checks. */
export async function listChecks(id, { limit = 20, before, signal } = {}) {
  const res = await api.get(`/monitors/${id}/checks`, { params: { limit, before }, signal });
  return { items: res.data.data, nextCursor: res.data.meta.nextCursor };
}

export async function getMonitorStats(id, range, { signal } = {}) {
  const res = await api.get(`/monitors/${id}/stats`, { params: { range }, signal });
  return res.data.data;
}
