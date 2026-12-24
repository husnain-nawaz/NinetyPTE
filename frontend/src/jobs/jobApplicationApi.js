import { getAuthToken } from '../utils/auth';

export function jobApplicationPath(jobId) {
  return '/api/cms/jobs/' + encodeURIComponent(jobId);
}

export async function jobRequest(path, options = {}) {
  const token = getAuthToken();
  const response = await fetch(path, {
    credentials: 'include', ...options,
    headers: { ...options.headers, ...(token && { Authorization: 'Bearer ' + token }) },
  });
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw Object.assign(new Error(payload?.message || 'Could not complete the request. Try again.'), { status: response.status });
  }
  return payload.data;
}

export function getJobApplicationStatus(jobId, signal) {
  return jobRequest(jobApplicationPath(jobId) + '/application-status', { signal, cache: 'no-store' });
}
