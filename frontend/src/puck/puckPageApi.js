import { getAuthToken } from '../utils/auth';

async function requestPuckPage(path, options = {}) {
  const query = new URLSearchParams({ path });
  const response = await fetch(`/api/cms/puck-page?${query}`, {
    cache: 'no-store',
    ...options,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    throw new Error(payload?.message || `Could not ${options.method === 'PUT' ? 'publish' : 'load'} page sections.`);
  }
  return payload.data;
}

export function fetchPuckPage(path, signal) {
  return requestPuckPage(path, { signal });
}

export function publishPuckPage(path, data) {
  const token = getAuthToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  return requestPuckPage(path, {
    method: 'PUT',
    credentials: 'include',
    headers,
    body: JSON.stringify(data),
  });
}
