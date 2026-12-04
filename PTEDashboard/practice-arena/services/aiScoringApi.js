import { getAuthToken } from '../../../frontend/src/utils/auth';

async function authFetchJson(url, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers,
  });

  const body = await res.json().catch(() => null);
  if (!res.ok || body?.success === false) {
    throw new Error(body?.message || `Request failed (${res.status})`);
  }

  return body?.data;
}

/**
 * Submits a student's Practice or Mock attempt to `POST /api/ai-eval/score`.
 */
export function submitAttemptForScoring(payload) {
  return authFetchJson('/api/ai-eval/score', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Requests live IPA + phoneme breakdown for a clicked word inside the AI Score modal.
 */
export function fetchWordPronunciationDetail(payload) {
  return authFetchJson('/api/ai-eval/word-detail', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Loads past AI-scored attempts for a given question from `u340392193_npte_ai_eval`.
 */
export async function fetchQuestionEvaluationHistory({ skill, taskSlug, questionId }) {
  const rows = await authFetchJson('/api/ai-eval').catch(() => []);
  if (!Array.isArray(rows)) return [];
  const qStr = String(questionId || '');
  return rows.filter(
    (r) =>
      r.skill === skill &&
      r.taskSlug === taskSlug &&
      (!qStr || String(r.sourceRefId) === qStr)
  );
}
