import { getAuthToken, getStoredUser } from '../../frontend/src/utils/auth';
import { readMockLearningSession } from './learningHistoryStorage';

export async function mockExamRequest(path, { method = 'GET', body, signal } = {}) {
  const token = getAuthToken();
  const response = await fetch(`/api/mock-tests${path}`, {
    method, signal, credentials: 'include', cache: 'no-store',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw Object.assign(new Error(payload?.message || 'Could not reach the mock test service.'), { status: response.status });
  }
  return payload.data;
}

function keyForTrack(track) {
  return `ninetypte_managed_mock_${getStoredUser()?.id ?? 'student'}_${track}`;
}

export function readManagedResume(track) {
  return readMockLearningSession(keyForTrack(track), value => value.savedAt);
}

export function writeManagedResume(track, value) {
  try {
    if (value) localStorage.setItem(keyForTrack(track), JSON.stringify({ ...value, savedAt: new Date().toISOString() }));
    else localStorage.removeItem(keyForTrack(track));
  } catch {
    // The live session can still run when local storage is unavailable.
  }
}
