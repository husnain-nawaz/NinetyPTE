import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { ensureQuestionBankTables, findActivePracticeQuestion, listPracticeContent, listPracticeQuestionIndex, listQuestionsByTrack } from './questionBank.model.js';
import { getQuestionBankRevision } from './questionBankUpdates.js';

const indexCache = new Map();
const questionCache = new Map();
const contentCache = new Map();
const cacheLifetimeMs = 60_000;
const compress = promisify(gzip);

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

export async function readPracticeIndex(scope) {
  const revision = await getQuestionBankRevision(scope).catch(() => null);
  const key = JSON.stringify([scope.track, scope.skill, scope.taskSlug]);
  const body = await readCached(indexCache, key, revision, 64, async () => {
    const data = await listPracticeQuestionIndex(scope);
    const json = Buffer.from(JSON.stringify({ success: true, message: 'OK', data }));
    const compressed = json.length >= 1024 ? await compress(json) : null;
    return { json, compressed };
  });
  return { ...body, revision };
}

export async function readPracticeQuestion(scope, reference) {
  const revision = await getQuestionBankRevision(scope).catch(() => null);
  const key = JSON.stringify([scope.track, scope.skill, scope.taskSlug, reference]);
  const data = await readCached(questionCache, key, revision, 512, async () => {
    if (reference) return findActivePracticeQuestion({ ...scope, questionId: reference, includeDetails: true });
    await ensureQuestionBankTables();
    const [first] = await listQuestionsByTrack({ ...scope, limit: 1 });
    return first ?? null;
  });
  return { data, revision };
}

export async function readPracticeContent(scope, options) {
  const revision = await getQuestionBankRevision(scope).catch(() => null);
  const key = JSON.stringify([scope.track, scope.skill, scope.taskSlug, options.codes || options.query]);
  return readCached(contentCache, key, revision, 128, () => listPracticeContent(scope, options));
}
