import { getAuthToken } from '../../../frontend/src/utils/auth';

/**
 * Submits a student's Practice or Mock attempt to `POST /api/ai-eval/score`
 * (deterministic scoring for objective Reading/Listening, Gemini Free Tier for Speaking/Writing).
 */
export async function submitAttemptForScoring(payload) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch('/api/ai-eval/score', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify(payload),
  });

  const body = await res.json().catch(() => null);
  if (!res.ok || body?.success === false) {
    throw new Error(body?.message || `Scoring failed (${res.status})`);
  }

  return body?.data;
}
