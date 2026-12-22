import { getOptionalQuestionMediaTypes } from '../../../backend/modules/question-bank/questionVisuals.js';
import { getEssayQuestionText, isWriteEssayTask } from '../../../backend/modules/question-bank/essayQuestion.js';
import { getAuthToken } from '../../../frontend/src/utils/auth';

const DIFFICULTY_LABELS = new Map([['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Difficult'], ['difficult', 'Difficult']]);

function sessionHeaders() {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

export async function searchPracticeQuestions({ track, skill, taskSlug, query, page, signal }) {
  const params = new URLSearchParams({ skill, taskType: taskSlug, q: query, page: String(page) });
  const res = await fetch(`/api/questions/${encodeURIComponent(track)}/search?${params}`, {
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

function mapPracticeQuestion(item, { skill, taskSlug }, includeDetails = true) {
  const mediaTypes = getOptionalQuestionMediaTypes(item.skill || skill, item.taskSlug || taskSlug);
  const isWriteEssay = isWriteEssayTask(item.skill || skill, item.taskSlug || taskSlug);
  const mediaKind = item.mediaKind || (item.videoUrl ? 'video' : item.imageUrl ? 'image' : 'audio');
  return {
    id: item.questionCode || String(item.id),
    dbId: item.id,
    questionCode: item.questionCode,
    skill: item.skill || skill,
    taskSlug: item.taskSlug || taskSlug,
    title: item.title,
    difficulty: DIFFICULTY_LABELS.get(item.difficulty) ?? null,
    prediction: Boolean(item.isPrediction),
    newPrediction: Boolean(item.isPrediction),
    isNew: true,
    fromDatabase: true,
    practicedCount: item.practicedCount ?? 0,
    appearedCount: 1,
    contentSnippet: isWriteEssay ? getEssayQuestionText(item) : item.promptText || '',
    imageType: item.imageType ?? null,
    ...(mediaTypes && { questionType: mediaTypes[mediaKind] }),
    ...(includeDetails && {
      promptDocument: item.promptDocument || null,
      transcriptText: isWriteEssay ? '' : item.transcriptText || '',
      audioUrl: item.audioUrl || '',
      imageUrl: item.imageUrl || '',
      videoUrl: item.videoUrl || '',
      voiceAgent: item.modelAnswer?.voiceAgent || '',
      modelAnswer: item.modelAnswer || null,
    }),
    bookmarked: false,
  };
}

async function readPracticeResource(path, { track, skill, taskSlug, signal }, filters = {}) {
  const params = new URLSearchParams({ skill, taskType: taskSlug });
  for (const [key, value] of Object.entries(filters)) {
    for (const item of [].concat(value)) if (item) params.append(key, item);
  }
  const response = await fetch(`/api/questions/${encodeURIComponent(track)}/${path}?${params}`, {
    credentials: 'include', headers: sessionHeaders(), signal,
  });
  if (!response.ok) throw new Error('Unable to load practice questions right now.');
  const body = await response.json();
  return { data: body.data, headers: response.headers };
}

export async function fetchPracticeReferences(scope, references) {
  const { data, headers } = await readPracticeResource('practice-index', scope, { reference: references });
  if (!Array.isArray(data)) throw new Error('Unable to load practice questions right now.');
  return { rows: data.map((item) => mapPracticeQuestion(item, scope, false)), revision: headers.get('X-Question-Bank-Revision') };
}

export async function fetchPracticePage({ track, skill, taskSlug, signal }, options) {
  const params = new URLSearchParams({ skill, taskType: taskSlug });
  const response = await fetch(`/api/questions/${encodeURIComponent(track)}/practice-page?${params}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...sessionHeaders() },
    signal,
    body: JSON.stringify(options),
  });
  if (!response.ok) throw new Error('Unable to load this page of practice questions.');
  const { data } = await response.json();
  return {
    ...data,
    rows: data.rows.map((item) => mapPracticeQuestion(item, { skill, taskSlug }, false)),
    revision: response.headers.get('X-Question-Bank-Revision'),
  };
}

export async function fetchPracticeQuestion(scope, reference = '', { position, navigation } = {}) {
  const { data, headers } = await readPracticeResource('practice-question', scope, { reference, position, navigation: navigation ? '1' : undefined });
  return {
    question: data ? mapPracticeQuestion(data, scope) : null,
    revision: headers.get('X-Question-Bank-Revision'),
    position: Number(headers.get('X-Practice-Position')),
    total: Number(headers.get('X-Practice-Total')),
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
export async function fetchPredictionQuestions({ track = 'academic', limit = 40 } = {}) {
  const safeTrack = track === 'core' ? 'core' : 'academic';
  const res = await fetch(
    `/api/questions/${safeTrack}?predictionOnly=true&limit=${Math.min(Math.max(Number(limit) || 40, 1), 100)}`,
    { credentials: 'include', cache: 'no-store', headers: sessionHeaders() }
  );
  if (!res.ok) return [];
  const payload = await res.json().catch(() => null);
  return Array.isArray(payload?.data) ? payload.data : [];
}

/**
 * Looks up a word's IPA, definitions, and usage examples via the backend dictionary endpoint.
 */
export async function lookupDictionaryWord(word, signal) {
  const response = await fetch(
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
