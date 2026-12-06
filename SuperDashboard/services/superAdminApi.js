import { getAuthToken } from '../../frontend/src/utils/auth';
import { openQuestionBankUpdates } from '../../PTEDashboard/practice-arena/services/practiceApi';

function notifyQuestionBankUpdated(tracks, task = {}) {
  const channel = openQuestionBankUpdates();
  if (!channel) return;
  try {
    channel.postMessage({ tracks, skill: task.skill, taskSlug: task.taskSlug });
  } catch {
    // Students can still receive updates from the question API.
  } finally {
    channel.close();
  }
}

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
    limit: '200',
  });
  if (skill) params.set('skill', skill);
  if (taskSlug) params.set('taskType', taskSlug);
  return apiRequest(`/api/questions/${encodeURIComponent(track)}/manage?${params.toString()}`);
}

export async function saveTrackQuestion(track, payload) {
  const saved = await apiRequest(`/api/questions/${encodeURIComponent(track)}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  notifyQuestionBankUpdated(saved?.tracks || [track], payload);
  return saved;
}

export async function deleteTrackQuestion(track, id) {
  const deleted = await apiRequest(`/api/questions/${encodeURIComponent(track)}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  notifyQuestionBankUpdated([track]);
  return deleted;
}

export function fetchMediaLibrary({ signal, ...filters }) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  return apiRequest(`/api/media/library?${params}`, { signal });
}

const MIME_BY_EXTENSION = new Map(Object.entries({
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp', mp3: 'audio/mpeg', wav: 'audio/wav',
  webm: 'audio/webm', m4a: 'audio/mp4', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
}));

export async function uploadLibraryFile(file, { purpose, transcriptText = '' } = {}) {
  const extension = file.name.toLowerCase().split('.').at(-1);
  const defaultMimeType = MIME_BY_EXTENSION.get(extension);
  const mimeType = /^(image|audio)\//i.test(file.type) ? file.type.toLowerCase() : defaultMimeType;
  if (!mimeType) throw new Error('Choose a supported image or audio file.');
  const mediaPurpose = mimeType.startsWith('image/') ? 'image' : 'question_audio';
  if (purpose && mediaPurpose !== purpose) {
    throw new Error(purpose === 'image' ? 'Choose an image file.' : 'Choose an audio file.');
  }
  if (file.size > 8 * 1024 * 1024) throw new Error('The file exceeds the 8 MB limit.');
  const dataBase64 = await fileToDataUrl(file);
  return apiRequest('/api/media/upload', {
    method: 'POST',
    body: JSON.stringify({ dataBase64, mimeType, purpose: mediaPurpose, transcriptText, originalName: file.name }),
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

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}
