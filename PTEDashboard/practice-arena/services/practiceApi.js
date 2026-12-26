import { getEssayQuestionText, isWriteEssayTask } from '../../../backend/modules/question-bank/essayQuestion.js';
import { getAuthToken } from '../../../frontend/src/utils/auth';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';
import { mapPracticeQuestion, readPracticeQuestionData } from './practiceQuestionData.js';

const PRACTICE_REQUEST_TIMEOUT_MS = 15_000;

export async function loadPracticeUntilReady(load, signal) {
  let delay = 1_500;
  let refresh = false;
  while (!signal.aborted) {
    try {
      return await load(refresh);
    } catch {
      if (signal.aborted) break;
      await new Promise((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          signal.removeEventListener('abort', finish);
          resolve();
        };
        const timer = setTimeout(finish, delay);
        signal.addEventListener('abort', finish, { once: true });
      });
      refresh = true;
      delay = Math.min(delay * 2, 30_000);
    }
  }
  return null;
}

function sessionHeaders() {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

export async function requestQuestionAppearances({ track, skill, taskSlug, dbId }, { method = 'GET', examDate, signal } = {}) {
  const params = new URLSearchParams({ skill, taskType: taskSlug });
  const datePath = method === 'DELETE' ? `/${encodeURIComponent(examDate)}` : '';
  const timeout = AbortSignal.timeout(PRACTICE_REQUEST_TIMEOUT_MS);
  const response = await fetch(`/api/questions/${encodeURIComponent(track)}/appearances/${encodeURIComponent(dbId)}${datePath}?${params}`, {
    method, credentials: 'include', cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...sessionHeaders() },
    body: method === 'POST' ? JSON.stringify({ examDate }) : undefined,
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success || !Array.isArray(body.data?.dates)) {
    throw new Error(body?.message || 'Appearance reports are unavailable right now. Try again.');
  }
  return body.data;
}

export async function searchPracticeQuestions({ track, skill, taskSlug, query, page, signal }) {
  const params = new URLSearchParams({ skill, taskType: taskSlug, q: query, page: String(page) });
  const res = await fetchWithServiceRetry(`/api/questions/${encodeURIComponent(track)}/search?${params}`, {
    credentials: 'include', headers: sessionHeaders(), cache: 'no-store', signal,
  });
  if (!res.ok) throw new Error('Could not search questions. Try again.');
  const { data } = await res.json();
  return {
    ...data,
    items: data.items.map((question) => ({ ...question, dbId: question.id, id: question.questionCode, skill, taskSlug })),
  };
}

export function openPracticeQuestionUpdates({ track, skill, taskSlug }) {
  if (typeof EventSource !== 'function') return null;
  const params = new URLSearchParams({ skill, taskType: taskSlug });
  return new EventSource(`/api/questions/${encodeURIComponent(track)}/updates?${params}`);
}

async function fetchPracticeResource(url, { readOnly = false, ...options } = {}) {
  const response = await fetchWithServiceRetry(url, { credentials: 'include', cache: 'no-store', ...options }, {
    readOnly, timeoutMs: PRACTICE_REQUEST_TIMEOUT_MS,
  });
  if (!response.ok) throw new Error('Unable to load practice questions right now.');
  const body = await response.json();
  if (body?.success !== true || !Object.hasOwn(body, 'data')) {
    throw new Error('The practice response was incomplete.');
  }
  return { data: body.data, headers: response.headers };
}

async function readPracticeResource(path, { track, skill, taskSlug, signal }, filters = {}) {
  const params = new URLSearchParams({ skill, taskType: taskSlug });
  for (const [key, value] of Object.entries(filters)) {
    for (const item of [].concat(value)) if (item) params.append(key, item);
  }
  return fetchPracticeResource(`/api/questions/${encodeURIComponent(track)}/${path}?${params}`, { headers: sessionHeaders(), signal });
}

export async function fetchPracticeReferences(scope, references) {
  const { data, headers } = await readPracticeResource('practice-index', scope, { reference: references });
  if (!Array.isArray(data)) throw new Error('Unable to load practice questions right now.');
  return { rows: data.map((item) => mapPracticeQuestion(item, scope)), revision: headers.get('X-Question-Bank-Revision') };
}

export async function fetchPracticePage({ track, skill, taskSlug, signal }, options) {
  const params = new URLSearchParams({ skill, taskType: taskSlug });
  const { data, headers } = await fetchPracticeResource(`/api/questions/${encodeURIComponent(track)}/practice-page?${params}`, {
    method: 'POST',
    readOnly: true,
    headers: { 'Content-Type': 'application/json', ...sessionHeaders() },
    signal,
    body: JSON.stringify(options),
  });
  if (!Array.isArray(data?.rows) || !Number.isSafeInteger(data.total) || data.total < 0 ||
      !Number.isSafeInteger(data.page) || !Number.isSafeInteger(data.totalPages) ||
      data.page < 1 || data.page > data.totalPages || data.rows.length > options.pageSize ||
      Boolean(data.rows.length) !== Boolean(data.total)) {
    throw new Error('The practice page response was incomplete.');
  }
  return {
    ...data,
    rows: data.rows.map((item) => mapPracticeQuestion(item, { skill, taskSlug })),
    revision: headers.get('X-Question-Bank-Revision'),
  };
}

export async function fetchPracticeQuestion(scope, reference = '', { position, navigation, refresh } = {}) {
  const { data, headers } = await readPracticeResource('practice-question', scope, {
    reference, position, navigation: navigation ? '1' : undefined, refresh: refresh ? '1' : undefined,
  });
  const question = readPracticeQuestionData(data, scope, reference);
  const questionPosition = Number(headers.get('X-Practice-Position'));
  const total = Number(headers.get('X-Practice-Total'));
  if (question && (navigation || position) && (!Number.isSafeInteger(questionPosition) || !Number.isSafeInteger(total) ||
      questionPosition < 1 || questionPosition > total || (position && questionPosition !== Math.min(position, total)))) {
    throw new Error('The practice question position was incomplete.');
  }
  return {
    question,
    revision: headers.get('X-Question-Bank-Revision'),
    position: questionPosition,
    total,
  };
}

export async function fetchPracticeContent(scope, codes) {
  const { data } = await readPracticeResource('practice-content', scope, { code: codes });
  return new Map(data.map((item) => [
    item.questionCode,
    isWriteEssayTask(scope.skill, scope.taskSlug) ? getEssayQuestionText(item) : item.promptText || '',
  ]));
}

/**
 * Fetches active Super Admin Weekly Prediction questions across all tasks for a given track.
 */
export async function fetchPredictionQuestions({ track = 'academic', limit = 40, signal } = {}) {
  const safeTrack = track === 'core' ? 'core' : 'academic';
  const res = await fetchWithServiceRetry(
    `/api/questions/${safeTrack}?predictionOnly=true&limit=${Math.min(Math.max(Number(limit) || 40, 1), 100)}`,
    { credentials: 'include', cache: 'no-store', headers: sessionHeaders(), signal }
  );
  if (!res.ok) return [];
  const payload = await res.json().catch(() => null);
  return Array.isArray(payload?.data) ? payload.data : [];
}

/**
 * Looks up a word's IPA, definitions, and usage examples via the backend dictionary endpoint.
 */
export async function lookupDictionaryWord(word, signal) {
  const response = await fetchWithServiceRetry(
    `/api/practice/dictionary?word=${encodeURIComponent(word)}`,
    { signal, credentials: 'include', headers: sessionHeaders() }
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success === false || !payload?.data) {
    throw new Error(
      response.status === 404
        ? payload?.message || 'No dictionary entry found.'
        : payload?.message || 'Dictionary lookup unavailable.'
    );
  }
  return payload.data;
}
