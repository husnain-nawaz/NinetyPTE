import { getAuthToken } from '../../../frontend/src/utils/auth';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';

async function requestVocab(path, { signal, body } = {}) {
  const token = getAuthToken();
  const response = await fetchWithServiceRetry(`/api/practice/vocab${path}`, {
    credentials: 'include',
    method: body ? 'PATCH' : 'GET',
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    signal,
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) throw new Error(payload?.message || 'Vocabulary is temporarily unavailable.');
  return payload.data;
}

export function fetchVocabulary(track, options = {}, signal) {
  return requestVocab(`?${new URLSearchParams({ track, ...options })}`, { signal });
}

export function fetchVocabWord(word, signal) {
  return requestVocab(`/word?${new URLSearchParams({ word })}`, { signal });
}

export function saveVocabWord(word, changes) {
  return requestVocab('/word', { body: { word, ...changes } });
}
