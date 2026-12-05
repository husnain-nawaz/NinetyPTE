/**
 * Fetches Super Admin–created practice questions from dedicated Academic/Core databases
 * and maps them into the shape consumed by PracticeArenaShell components.
 */
export async function fetchDynamicTaskQuestions({ track = 'academic', skill, taskSlug }) {
  const safeTrack = track === 'core' ? 'core' : 'academic';
  const params = new URLSearchParams({
    skill: String(skill || 'speaking'),
    taskType: String(taskSlug || 'read-aloud'),
    limit: '100',
  });

  const res = await fetch(`/api/questions/${safeTrack}?${params.toString()}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const payload = await res.json().catch(() => null);
  const rows = Array.isArray(payload?.data) ? payload.data : [];

  return rows.map((item) => ({
    id: item.questionCode || String(item.id),
    dbId: item.id,
    questionCode: item.questionCode,
    title: item.title,
    difficulty: item.difficulty
      ? item.difficulty.charAt(0).toUpperCase() + item.difficulty.slice(1)
      : 'Medium',
    prediction: Boolean(item.isPrediction),
    newPrediction: Boolean(item.isPrediction),
    isNew: true,
    fromDatabase: true,
    practicedCount: 0,
    appearedCount: 1,
    contentSnippet: item.promptText || '',
    transcriptText: item.transcriptText || '',
    audioUrl: item.audioUrl || '',
    imageUrl: item.imageUrl || '',
    voiceAgent: item.modelAnswer?.voiceAgent || '',
    modelAnswer: item.modelAnswer || null,
    bookmarked: false,
  }));
}

/**
 * Fetches active Super Admin Weekly Prediction questions across all tasks for a given track.
 */
export async function fetchPredictionQuestions({ track = 'academic', limit = 40 } = {}) {
  const safeTrack = track === 'core' ? 'core' : 'academic';
  const res = await fetch(
    `/api/questions/${safeTrack}?predictionOnly=true&limit=${Math.min(Math.max(Number(limit) || 40, 1), 100)}`,
    { credentials: 'include', cache: 'no-store' }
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
    { signal, credentials: 'include' }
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
