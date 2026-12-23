import { getAuthToken } from '../../../frontend/src/utils/auth';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';

function authHeaders(extra = {}) {
  const token = getAuthToken();
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function requestCmsJson(url, options = {}, fallbackMsg = 'CMS request failed.') {
  const response = await fetchWithServiceRetry(url, {
    cache: 'no-store',
    ...options,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    throw Object.assign(new Error(payload?.message || fallbackMsg), { status: response.status });
  }
  return payload.data;
}

export function fetchPuckPage(path, { signal, editor = false } = {}) {
  const query = new URLSearchParams({ path });
  if (editor) query.set('editor', '1');
  const options = editor ? { signal, credentials: 'include', headers: authHeaders() } : { signal };
  return requestCmsJson(`/api/cms/puck-page?${query}`, options, 'Could not load page sections.');
}

export function fetchTrashedPuckPages({ signal }) {
  return requestCmsJson('/api/cms/puck-pages/recycle-bin', { signal, credentials: 'include', headers: authHeaders() });
}

export function restorePuckPage(id) {
  return requestCmsJson(`/api/cms/puck-pages/recycle-bin/${id}/restore`, { method: 'POST', credentials: 'include', headers: authHeaders() });
}

export function purgePuckPage(id) {
  return requestCmsJson(`/api/cms/puck-pages/recycle-bin/${id}`, { method: 'DELETE', credentials: 'include', headers: authHeaders() });
}

export function fetchPublishedPuckPages(signal, includeDrafts = false, includeKeyphrases = false) {
  const query = new URLSearchParams();
  if (includeDrafts) query.set('drafts', '1');
  if (includeKeyphrases) query.set('keyphrases', '1');
  return requestCmsJson(
    `/api/cms/puck-pages${query.size ? `?${query}` : ''}`,
    {
      signal,
      credentials: 'include',
      headers: authHeaders(),
    },
    'Could not load published pages list.'
  );
}

export function fetchPublishedBlogPages(signal) {
  return requestCmsJson('/api/cms/puck-blog-posts', { signal }, 'Could not load blog posts.');
}

export function fetchPageSeo(path, signal) {
  const query = new URLSearchParams({ path });
  return requestCmsJson(`/api/cms/seo-page?${query}`, { signal, credentials: 'include', headers: authHeaders() }, 'Could not load SEO settings.');
}

export function savePageSeo(path, seo, revision, { slug, pageTitle } = {}) {
  const query = new URLSearchParams({ path });
  return requestCmsJson(`/api/cms/seo-page?${query}`, {
    method: 'PUT',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ seo, revision, slug, pageTitle }),
  }, 'Could not save SEO settings.');
}

export function fetchSeoRedirects(signal) {
  return requestCmsJson('/api/cms/seo-redirects', { signal, credentials: 'include', headers: authHeaders() }, 'Could not load redirects.');
}

export function saveSeoRedirects(rules, revision) {
  return requestCmsJson('/api/cms/seo-redirects', {
    method: 'PUT',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ rules, revision }),
  }, 'Could not save redirects.');
}

export function createPuckPage(details) {
  return requestCmsJson('/api/cms/puck-pages', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(details),
  }, 'Could not create a public page.');
}

export function updateLandingPage(path, details, revision) {
  const query = new URLSearchParams({ path });
  return requestCmsJson(`/api/cms/puck-page?${query}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ ...details, revision }),
  }, 'Could not save page settings.');
}

export function publishPuckPage(path, data, revision, { publicationMode, publishAt, slug } = {}) {
  const query = new URLSearchParams({ path });
  return requestCmsJson(
    `/api/cms/puck-page?${query}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ...data, revision: revision || undefined, publicationMode, publishAt, slug }),
    },
    'Could not publish page sections.'
  );
}

export function deletePuckPageSections(path, revision) {
  const query = new URLSearchParams({ path });
  if (revision) query.set('revision', revision);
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
