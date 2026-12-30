import { SESSION_ENDED_HEADER } from '../../../backend/shared/authSession.js';

export const SESSION_CHECK_EVENT = 'ninetypte:check-session';
const TEMPORARY_SERVICE_STATUSES = new Set([502, 503, 504]);

export function readRetryAfterMs(response) {
  const retryAfter = response?.headers.get('Retry-After')?.trim();
  if (!retryAfter) return 0;
  const requested = /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now();
  return Number.isFinite(requested) ? Math.min(2_147_483_647, Math.max(0, requested)) : 0;
}

function retryDelay(response, attempt) {
  const backoff = Math.min(30_000, 1000 * 2 ** attempt) * (0.8 + Math.random() * 0.2);
  return Math.max(backoff, readRetryAfterMs(response));
}

function waitForRetry(delay, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel);
      resolve();
    }, delay);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal?.addEventListener('abort', cancel, { once: true });
  });
}

function observeSession(response) {
  if (response.status === 401 && response.headers.get(SESSION_ENDED_HEADER) === '1' && typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_CHECK_EVENT));
  }
  return response;
}

// Keep reads pending across a temporary outage. Only opt in a different method when repeated execution is safe.
export async function fetchWithServiceRetry(input, options = {}, { readOnly = false, timeoutMs } = {}) {
  const request = typeof Request !== 'undefined' && input instanceof Request ? input : null;
  const method = (options.method ?? request?.method ?? 'GET').toUpperCase();
  const retryable = method === 'GET' || method === 'HEAD' || readOnly;
  if (!retryable && !timeoutMs) return observeSession(await fetch(input, options));

  const signal = options.signal ?? request?.signal;
  for (let attempt = 0; ; attempt += 1) {
    signal?.throwIfAborted();
    const timeout = timeoutMs ? AbortSignal.timeout(timeoutMs) : null;
    const attemptSignal = signal && timeout ? AbortSignal.any([signal, timeout]) : (signal ?? timeout);
    let response;
    try {
      response = await fetch(request && retryable && request.body ? request.clone() : input, { ...options, signal: attemptSignal });
    } catch (error) {
      if (!retryable || signal?.aborted || (!timeout?.aborted && !(attempt > 0 && error instanceof TypeError))) throw error;
    }
    if (response && (!retryable || !TEMPORARY_SERVICE_STATUSES.has(response.status))) return observeSession(response);
    response?.body?.cancel().catch(() => {});
    await waitForRetry(retryDelay(response, attempt), signal);
  }
}
