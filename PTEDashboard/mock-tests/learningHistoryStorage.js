import { getStoredUser } from '../../frontend/src/utils/auth';
import { learningHistoryBoundaries } from '../../backend/shared/learningRetention.js';

const legacyOwner = getStoredUser()?.id;

export function localMockKey(key) {
  const userId = getStoredUser()?.id;
  if (!userId) return `${key}:guest`;
  const scoped = `${key}:user:${userId}`;
  try {
    const legacy = localStorage.getItem(key);
    if (legacy !== null && userId === legacyOwner) {
      if (localStorage.getItem(scoped) === null) localStorage.setItem(scoped, legacy);
      localStorage.removeItem(key);
    }
  } catch {
    // Private browsing can prevent local history access.
  }
  return scoped;
}

export function readMockLearningLists(key, timestamp) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    const { hiddenThrough, discardThrough } = learningHistoryBoundaries(getStoredUser()?.learningHistory);
    const retained = Array.isArray(list) ? list.filter(item => timestamp(item) > discardThrough) : [];
    if (Array.isArray(list) && list.length !== retained.length) localStorage.setItem(key, JSON.stringify(retained));
    return {
      visible: retained.filter(item => timestamp(item) > hiddenThrough),
      hidden: retained.filter(item => timestamp(item) <= hiddenThrough),
    };
  } catch {
    return { visible: [], hidden: [] };
  }
}

export function readMockLearningSession(key, date) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (!saved) return null;
    const { hiddenThrough, discardThrough } = learningHistoryBoundaries(getStoredUser()?.learningHistory);
    const recordedAt = Date.parse(date(saved));
    if (!Number.isFinite(recordedAt)) return hiddenThrough || getStoredUser()?.learningHistory?.purgedThrough ? null : saved;
    if (recordedAt <= discardThrough) localStorage.removeItem(key);
    return recordedAt > Math.max(hiddenThrough, discardThrough) ? saved : null;
  } catch {
    return null;
  }
}
