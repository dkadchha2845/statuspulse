import api from './client.js';

export async function getHealth({ signal } = {}) {
  const res = await api.get('/health', { signal });
  return res.data.data;
}
