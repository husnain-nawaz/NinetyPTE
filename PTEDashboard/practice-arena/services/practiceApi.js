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

/**
 * Fetches Super Admin–created practice questions from dedicated Academic/Core databases
 * and maps them into the shape consumed by PracticeArenaShell components.
 */
export async function fetchDynamicTaskQuestions({ track = 'academic', skill, taskSlug, allPages = false, signal, onRevision }) {
  const safeTrack = track === 'core' ? 'core' : 'academic';
  const pageSize = 100;
  const params = new URLSearchParams({
    skill: String(skill || 'speaking'),
    taskType: String(taskSlug || 'read-aloud'),
    limit: String(pageSize),
  });

  const rows = [];
  let beforeId = Infinity;
  for (;;) {
    const res = await fetch(`/api/questions/${safeTrack}?${params.toString()}`, {
      credentials: 'include',
      headers: sessionHeaders(),
      cache: 'no-store',
      signal,
    });
    if (!res.ok) throw new Error('Unable to load practice questions right now.');
    if (beforeId === Infinity) onRevision?.(res.headers.get('X-Question-Bank-Revision'));
    const { data: page } = await res.json();
    if (!Array.isArray(page)) throw new Error('Unable to load practice questions right now.');

    const lastId = Number(page.at(-1)?.id);
    if (lastId >= beforeId) break;
    rows.push(...page);
    if (!allPages || page.length < pageSize) break;
    if (!Number.isSafeInteger(lastId) || lastId < 1) {
      throw new Error('Unable to load practice questions right now.');
    }
    beforeId = lastId;
    params.set('beforeId', String(beforeId));
  }

  return rows.map((item) => {
    const mediaTypes = getOptionalQuestionMediaTypes(item.skill || skill, item.taskSlug);
    const isWriteEssay = isWriteEssayTask(item.skill || skill, item.taskSlug || taskSlug);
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
      practicedCount: 0,
      appearedCount: 1,
      contentSnippet: isWriteEssay ? getEssayQuestionText(item) : item.promptText || '',
      promptDocument: item.promptDocument || null,
      transcriptText: isWriteEssay ? '' : item.transcriptText || '',
      audioUrl: item.audioUrl || '',
      imageUrl: item.imageUrl || '',
      imageType: item.imageType ?? null,
      videoUrl: item.videoUrl || '',
      ...(mediaTypes && {
        questionType: item.videoUrl ? mediaTypes.video : item.imageUrl ? mediaTypes.image : mediaTypes.audio,
      }),
      voiceAgent: item.modelAnswer?.voiceAgent || '',
      modelAnswer: item.modelAnswer || null,
      bookmarked: false,
    };
  });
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
