import { getAuthToken } from '../utils/auth';
import { readRetryAfterMs } from '../utils/fetchWithServiceRetry';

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
    throw Object.assign(new Error(payload?.message || 'Could not complete the request. Try again.'), {
      status: response.status,
      code: payload?.details?.code,
      retryAfterMs: readRetryAfterMs(response),
    });
  }
  return payload.data;
}

export async function getJobApplicationStatus(jobId, signal) {
  const status = await jobRequest(jobApplicationPath(jobId) + '/application-status', { signal, cache: 'no-store' });
  if (typeof status?.alreadyApplied !== 'boolean') throw new Error('Could not verify application status.');
  return status;
}

export async function getJobApplicationAvailability(jobId) {
  const status = await jobRequest(jobApplicationPath(jobId) + '/application-availability', { cache: 'no-store' });
  if (typeof status?.limitReached !== 'boolean') throw new Error('Could not check if this job is accepting applications.');
  return status;
}

export async function fetchResumeBlob(url, signal) {
  const token = getAuthToken();
  const response = await fetch(url, {
    credentials: 'include', cache: 'no-store', signal,
    headers: token ? { Authorization: 'Bearer ' + token } : undefined,
  });
  if (response.status === 404) throw new Error('The CV file is missing from storage.');
  if (!response.ok) throw new Error('Could not access this CV. Check your session and try again.');
  return response.blob();
}
