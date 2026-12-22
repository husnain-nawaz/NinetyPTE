import {
  ensureQuestionBankTables, findActivePracticeQuestion, getPracticeQuestionPosition,
  listPracticeContent, listPracticeQuestionIndex, listPracticeQuestionPage, listQuestionsByTrack,
} from './questionBank.model.js';
import { getQuestionBankRevision } from './questionBankUpdates.js';

const indexCache = new Map();
const pageCache = new Map();
const questionCache = new Map();
const contentCache = new Map();
const cacheLifetimeMs = 60_000;

function readCached(cache, key, revision, capacity, load) {
  if (revision === null) return load();
  const now = Date.now();
  const cached = cache.get(key);
  if (cached?.revision === revision && cached.expiresAt > now) return cached.result;

  const result = load().then((data) => {
    // A miss can be an arbitrary deep-link URL. Keep space for published questions.
    if (data === null && cache.get(key)?.result === result) cache.delete(key);
    return data;
  }).catch((error) => {
    if (cache.get(key)?.result === result) cache.delete(key);
    throw error;
  });
  cache.delete(key);
  cache.set(key, { revision, expiresAt: now + cacheLifetimeMs, result });
  if (cache.size > capacity) cache.delete(cache.keys().next().value);
  return result;
}

export async function readPracticeIndex(scope, references) {
  const revision = await getQuestionBankRevision(scope).catch(() => null);
  const key = JSON.stringify([scope.track, scope.skill, scope.taskSlug, references]);
  const data = await readCached(indexCache, key, revision, 128, () => listPracticeQuestionIndex(scope, references));
  return { data, revision };
}

export async function readPracticePage(scope, options, refresh = false) {
  const revision = await getQuestionBankRevision(scope).catch(() => null);
  const key = JSON.stringify([scope.track, scope.skill, scope.taskSlug, options]);
  if (refresh) pageCache.delete(key);
  const data = await readCached(pageCache, key, revision, 512, () => listPracticeQuestionPage(scope, options));
  return { data, revision };
}

export async function readPracticeQuestion(scope, { reference, position, navigation, refresh }) {
  const revision = await getQuestionBankRevision(scope).catch(() => null);
  const key = JSON.stringify([scope.track, scope.skill, scope.taskSlug, reference, position, navigation]);
  if (refresh) questionCache.delete(key);
  const result = await readCached(questionCache, key, revision, 512, async () => {
    if (reference) {
      const data = await findActivePracticeQuestion({ ...scope, questionId: reference, includeDetails: true });
      if (!data) return null;
      const location = navigation ? await getPracticeQuestionPosition(scope, data.id) : null;
      return { data, location };
    }
    await ensureQuestionBankTables();
    if (position || navigation) {
      const { items, page, total } = await listQuestionsByTrack({ ...scope, paging: { page: position || 1, pageSize: 1 } });
      return items.length ? { data: items[0], location: { position: page, total } } : null;
    }
    const [first] = await listQuestionsByTrack({ ...scope, limit: 1 });
    return first ? { data: first, location: null } : null;
  });
  return { data: result?.data ?? null, location: result?.location ?? null, revision };
}

export async function readPracticeContent(scope, codes) {
  const revision = await getQuestionBankRevision(scope).catch(() => null);
  const key = JSON.stringify([scope.track, scope.skill, scope.taskSlug, codes]);
  return readCached(contentCache, key, revision, 128, () => listPracticeContent(scope, codes));
}
