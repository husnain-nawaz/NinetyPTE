import { getAuthToken } from '../../frontend/src/utils/auth';

async function apiRequest(url, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    credentials: 'include',
    cache: 'no-store',
    ...options,
    headers,
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || payload?.success === false) {
    throw new Error(payload?.message || `Request failed with status ${res.status}`);
  }
  return payload?.data;
}

export function fetchQuestionSummary() {
  return apiRequest('/api/questions/summary');
}

export function fetchTrackQuestions({ track = 'academic', skill, taskSlug }) {
  const params = new URLSearchParams({
    includeInactive: 'true',
    limit: '200',
  });
  if (skill) params.set('skill', skill);
  if (taskSlug) params.set('taskType', taskSlug);
  return apiRequest(`/api/questions/${encodeURIComponent(track)}?${params.toString()}`);
}

export function saveTrackQuestion(track, payload) {
  return apiRequest(`/api/questions/${encodeURIComponent(track)}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteTrackQuestion(track, id) {
  return apiRequest(`/api/questions/${encodeURIComponent(track)}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchMediaLibrary({ purpose, search, beforeId, signal }) {
  const params = new URLSearchParams();
  if (purpose) params.set('purpose', purpose);
  if (search) params.set('search', search);
  if (beforeId) params.set('beforeId', beforeId);
  return apiRequest(`/api/media/library?${params}`, { signal });
}

export function uploadQuestionMedia({ dataBase64, mimeType, purpose = 'question_audio', transcriptText = '', originalName }) {
  return apiRequest('/api/media/upload', {
    method: 'POST',
    body: JSON.stringify({ dataBase64, mimeType, purpose, transcriptText, originalName }),
  });
}

export function generateQuestionVoiceAudio({ text, voiceId = 'female-uk' }) {
  return apiRequest('/api/questions/generate-audio', {
    method: 'POST',
    body: JSON.stringify({ text, voiceId }),
  });
}

export function fetchAiScoringStatus() {
  return apiRequest('/api/ai-eval/status');
}

export function saveAiScoringSettings(payload) {
  return apiRequest('/api/ai-eval/config', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function runAiScoringSampleTest(payload) {
  return apiRequest('/api/ai-eval/score', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}
