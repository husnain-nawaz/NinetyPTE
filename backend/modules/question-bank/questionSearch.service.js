import { createHash } from 'node:crypto';
import Fuse from 'fuse.js';
import { parseQuestionReference } from '../../shared/questionReference.js';
import { listQuestionSearchRows } from './questionBank.model.js';
import { getQuestionBankRevision } from './questionBankUpdates.js';
import { hasTypesense, indexQuestionSnapshot, searchQuestionSnapshot } from './typesenseQuestionIndex.js';

const BATCH_SIZE = 250;
const SNAPSHOT_TTL_MS = 60_000;
const RETRY_TYPESENSE_MS = 30_000;
const snapshots = new Map();
let retryTypesenseAt = 0;

function scopeKey({ track, skill, taskSlug }) {
  return `${track}_${skill}_${taskSlug}`;
}

function normalizeRow(row) {
  return {
    ...row,
    id: Number(row.id),
    title: row.title || '',
    promptText: row.promptText || '',
    transcriptText: row.transcriptText || '',
  };
}

async function loadSnapshot(scope) {
  const rows = [];
  let beforeId;
  for (;;) {
    const batch = await listQuestionSearchRows(scope, { beforeId, limit: BATCH_SIZE });
    rows.push(...batch.map(normalizeRow));
    if (batch.length < BATCH_SIZE) break;
    beforeId = Number(batch.at(-1).id);
  }
  const generation = createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 24);
  const fuse = new Fuse(rows, {
    keys: [
      { name: 'title', weight: 0.65 },
      { name: 'promptText', weight: 0.25 },
      { name: 'transcriptText', weight: 0.1 },
    ],
    threshold: 0.33,
    ignoreLocation: true,
    includeMatches: true,
    minMatchCharLength: 2,
  });
  return { rows, generation, fuse, index: null };
}

async function getSnapshot(scope, key) {
  const revision = await getQuestionBankRevision(scope).catch(() => '0');
  const cached = snapshots.get(key);
  if (cached?.revision === revision && cached.expires > Date.now()) return cached.result;
  const result = loadSnapshot(scope).then(async (snapshot) => {
    const previous = await cached?.result.catch(() => null);
    if (previous?.generation === snapshot.generation) snapshot.index = previous.index;
    return snapshot;
  });
  snapshots.set(key, { revision, expires: Date.now() + SNAPSHOT_TTL_MS, result });
  try {
    return await result;
  } catch (error) {
    if (snapshots.get(key)?.result === result) snapshots.delete(key);
    throw error;
  }
}

async function ensureIndex(key, snapshot) {
  snapshot.index ??= indexQuestionSnapshot(key, snapshot.generation, snapshot.rows).catch((error) => {
    snapshot.index = null;
    throw error;
  });
  await snapshot.index;
}

function handleTypesenseFailure() {
  if (retryTypesenseAt <= Date.now()) console.warn('[NinetyPTE] Typesense unavailable. Using local question search.');
  retryTypesenseAt = Date.now() + RETRY_TYPESENSE_MS;
}

export async function refreshQuestionSearch(scopes) {
  if (!hasTypesense) return;
  const distinct = new Map(scopes.map((scope) => [scopeKey(scope), scope]));
  for (const [key, scope] of distinct) {
    if (retryTypesenseAt > Date.now()) return;
    try {
      await ensureIndex(key, await getSnapshot(scope, key));
    } catch {
      handleTypesenseFailure();
    }
  }
}

function pageOf(hits, page, pageSize) {
  const offset = (page - 1) * pageSize;
  return { hits: hits.slice(offset, offset + pageSize), total: hits.length };
}

function findLocalMatches(snapshot, scope, query) {
  if (!query || query === '*') return snapshot.rows.map(({ id }) => ({ id }));
  const reference = parseQuestionReference(query);
  if (reference) {
    const belongsToTask = !reference.taskKeys.length || reference.taskKeys.includes(`${scope.skill}/${scope.taskSlug}`);
    return belongsToTask ? snapshot.rows.filter(({ id }) => id === reference.id) : [];
  }
  const lowerQuery = query.toLowerCase();
  const codeMatches = snapshot.rows.filter(({ questionCode }) => questionCode.toLowerCase() === lowerQuery);
  if (codeMatches.length) return codeMatches;
  if (query.length < 2) return snapshot.rows.filter(({ title }) => title.toLowerCase().startsWith(lowerQuery));
  return snapshot.fuse.search(query).map(({ item, matches }) => ({
    id: item.id,
    tokens: matches?.flatMap(({ indices, value }) => indices.map(([start, end]) => value.slice(start, end + 1))) || [],
  }));
}

function highlightText(text, tokens, length) {
  const terms = [...new Set(tokens.map((token) => token.trim()).filter((token) => token.length >= 2))]
    .sort((a, b) => b.length - a.length).slice(0, 24);
  const escaped = terms.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = escaped.length ? new RegExp(`(${escaped.join('|')})`, 'iu') : null;
  if (length && text.length > length) {
    const index = pattern ? text.search(pattern) : -1;
    const start = Math.max(0, index - 50);
    const end = start + length;
    text = `${start ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
  }
  return pattern ? text.split(pattern) : [text];
}

export async function searchPracticeQuestions(scope, { query, page, pageSize }) {
  const key = scopeKey(scope);
  const snapshot = await getSnapshot(scope, key);
  const text = query.trim().replace(/^#/, '').trim();
  const exact = parseQuestionReference(text) || snapshot.rows.some(({ questionCode }) => questionCode.toLowerCase() === text.toLowerCase());
  let result;
  if (hasTypesense && retryTypesenseAt <= Date.now() && text && text !== '*' && !exact && snapshot.rows.length) {
    try {
      await ensureIndex(key, snapshot);
      result = await searchQuestionSnapshot(key, snapshot.generation, text, page, pageSize);
    } catch {
      snapshot.index = null;
      handleTypesenseFailure();
    }
  }
  result ??= pageOf(findLocalMatches(snapshot, scope, text), page, pageSize);

  // Resolve each page through the current active rows so a stale index cannot expose a draft.
  const rows = await listQuestionSearchRows(scope, { questionIds: result.hits.map(({ id }) => id) });
  const byId = new Map(rows.map((row) => [Number(row.id), normalizeRow(row)]));
  const items = result.hits.flatMap(({ id, tokens = [] }) => {
    const row = byId.get(id);
    if (!row) return [];
    const { title, questionCode, promptText, transcriptText } = row;
    const snippet = tokens.some((token) => transcriptText.toLowerCase().includes(token.toLowerCase())) &&
      !tokens.some((token) => promptText.toLowerCase().includes(token.toLowerCase()))
      ? transcriptText : promptText || transcriptText;
    return [{ id, questionCode, title, titleParts: highlightText(title, tokens), snippetParts: highlightText(snippet, tokens, 190) }];
  });
  return { items, hasMore: page * pageSize < result.total };
}
