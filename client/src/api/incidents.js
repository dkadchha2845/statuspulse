import api from './client.js';

/** Returns `{ items, nextCursor }`; pass nextCursor as `before` for older incidents. */
export async function listIncidents({
  status = 'all',
  monitorId,
  limit = 20,
  before,
  signal,
} = {}) {
  const res = await api.get('/incidents', {
    params: { status, monitorId, limit, before },
    signal,
  });
  return { items: res.data.data, nextCursor: res.data.meta.nextCursor };
}
