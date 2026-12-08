import { getAuthToken } from '../utils/auth';

function authHeaders(extra = {}) {
  const token = getAuthToken();
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function requestCmsJson(url, options = {}, fallbackMsg = 'CMS request failed.') {
  const response = await fetch(url, {
    cache: 'no-store',
    ...options,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    throw new Error(payload?.message || fallbackMsg);
  }
  return payload.data;
}

export function fetchPuckPage(path, signal) {
  const query = new URLSearchParams({ path });
  return requestCmsJson(`/api/cms/puck-page?${query}`, { signal }, 'Could not load page sections.');
}

export function fetchPublishedPuckPages(signal) {
  return requestCmsJson(
    '/api/cms/puck-pages',
    {
      signal,
      credentials: 'include',
      headers: authHeaders(),
    },
    'Could not load published pages list.'
  );
}

export function publishPuckPage(path, data) {
  const query = new URLSearchParams({ path });
  return requestCmsJson(
    `/api/cms/puck-page?${query}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data),
    },
    'Could not publish page sections.'
  );
}

export function deletePuckPageSections(path) {
  const query = new URLSearchParams({ path });
  return requestCmsJson(
    `/api/cms/puck-page?${query}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: authHeaders(),
    },
    'Could not clear published page sections.'
  );
}
