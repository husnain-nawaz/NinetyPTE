import { getStoredUser } from '../../frontend/src/utils/auth';
import { learningHistoryBoundaries } from '../../backend/shared/learningRetention.js';

const legacyOwner = getStoredUser()?.id;

function mergeRecoveredMocks(key, scoped, recoveredIds) {
  for (const owner of recoveredIds) {
    const archived = `${key}:user:${owner}`;
    const archivedValue = localStorage.getItem(archived);
    if (archivedValue === null) continue;
    const current = localStorage.getItem(scoped);
    if (current === null) {
      localStorage.setItem(scoped, archivedValue);
    } else {
      const currentItems = JSON.parse(current);
      const archivedItems = JSON.parse(archivedValue);
      if (Array.isArray(currentItems) && Array.isArray(archivedItems)) {
        const identity = item => String(item?.id ?? item);
        const known = new Set(currentItems.map(identity));
        localStorage.setItem(scoped, JSON.stringify([...currentItems, ...archivedItems.filter(item => !known.has(identity(item)))]));
      }
    }
    localStorage.removeItem(archived);
  }
}

export function localMockKey(key) {
  const user = getStoredUser();
  const userId = user?.id;
  if (!userId) return `${key}:guest`;
  const scoped = `${key}:user:${userId}`;
  try {
    const legacy = localStorage.getItem(key);
    if (legacy !== null && userId === legacyOwner && !user.profileRestarted) {
      if (localStorage.getItem(scoped) === null) localStorage.setItem(scoped, legacy);
      localStorage.removeItem(key);
    }
    mergeRecoveredMocks(key, scoped, user.learningHistory?.recoveredProfileIds ?? []);
  } catch {
    // Private browsing can prevent local history access.
  }
  return scoped;
}

export function readMockLearningLists(key, timestamp, { preserveUndated = false } = {}) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    const history = getStoredUser()?.learningHistory;
    const { hiddenThrough, discardThrough } = learningHistoryBoundaries(history);
    const keepUndated = preserveUndated && !Date.parse(history?.purgedThrough);
    const date = (item) => {
      const time = timestamp(item);
      // A saved mock without a date may predate a recoverable reset.
      return !Number.isFinite(time) && keepUndated ? hiddenThrough || Infinity : time;
    };
    const retained = Array.isArray(list) ? list.filter(item => date(item) > discardThrough) : [];
    if (Array.isArray(list) && list.length !== retained.length) localStorage.setItem(key, JSON.stringify(retained));
    return {
      visible: retained.filter(item => date(item) > hiddenThrough),
      hidden: retained.filter(item => date(item) <= hiddenThrough),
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
