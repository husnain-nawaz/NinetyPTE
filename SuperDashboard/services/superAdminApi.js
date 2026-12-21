import { getAuthToken } from '../../frontend/src/utils/auth';
import { questionDateBounds } from './questionDateBounds';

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
    throw Object.assign(new Error(payload?.message || `Request failed with status ${res.status}`), {
      status: res.status, details: payload?.details,
    });
  }
  return payload?.data;
}

export function fetchQuestionSummary({ signal } = {}) {
  return apiRequest('/api/questions/summary', { signal });
}

export function fetchTrackQuestions({
  track = 'academic', skill, taskSlug, questionCode, search, difficulty, status, prediction,
  duplicatesOnly, dateOrder, dateFrom, dateThrough, beforeId, limit = 200, page, pageSize, signal,
}) {
  const params = new URLSearchParams({ limit });
  const filters = {
    skill, taskType: taskSlug, questionCode, search, difficulty, status, prediction, duplicatesOnly,
    dateOrder, ...questionDateBounds(dateFrom, dateThrough), beforeId, page, pageSize,
  };
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  return apiRequest(`/api/questions/${encodeURIComponent(track)}/manage?${params.toString()}`, { signal });
}

export async function downloadQuestionModuleArchive({ track, skill, taskSlug, signal }) {
  const query = new URLSearchParams({ skill, taskType: taskSlug });
  const url = `/api/questions/${encodeURIComponent(track)}/export.zip?${query}`;
  const response = await fetch(url, { method: 'HEAD', credentials: 'same-origin', cache: 'no-store', signal });
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('application/zip')) {
    const messages = {
      401: 'Sign in again to download question archives.',
      403: 'Question archives require Super Admin access.',
      400: 'Choose a valid track and question module.',
    };
    throw new Error(messages[response.status] || 'Could not start the question ZIP download. Try again.');
  }
  if (signal.aborted) return;
  const link = document.createElement('a');
  link.href = url;
  link.download = `${track}-${skill}-${taskSlug}-questions.zip`;
  link.click();
}

export function saveTrackQuestion(track, payload) {
  return apiRequest(`/api/questions/${encodeURIComponent(track)}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function inheritCoreQuestions(questionCodes) {
  return apiRequest('/api/questions/core/inherit', {
    method: 'POST',
    body: JSON.stringify({ questionCodes }),
  });
}

export function deleteTrackQuestion(track, id) {
  return apiRequest(`/api/questions/${encodeURIComponent(track)}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function unlinkCoreQuestion(questionCode) {
  return apiRequest('/api/questions/core/unlink', {
    method: 'POST',
    body: JSON.stringify({ questionCode }),
  });
}

export function fetchQuestionRecycleBin({ track, kind, skill, taskSlug, page, pageSize, signal }) {
  const params = new URLSearchParams({ kind, page, pageSize });
  if (skill && taskSlug) {
    params.set('skill', skill);
    params.set('taskType', taskSlug);
  }
  return apiRequest(`/api/questions/${encodeURIComponent(track)}/recycle-bin?${params}`, { signal });
}

export function updateQuestionRecycleBin({ track, kind, id, restore }) {
  const path = `/api/questions/${encodeURIComponent(track)}/recycle-bin/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`;
  return apiRequest(restore ? `${path}/restore` : path, { method: restore ? 'POST' : 'DELETE' });
}

export function fetchManagedMedia({ signal, ...filters }) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  return apiRequest(`/api/media/library?${params}`, { signal });
}

export function deleteManagedMedia(id) {
  return apiRequest(`/api/media/library/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function fetchAdminUsers({ signal, scope, ...filters } = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value != null && value !== '') params.set(key, String(value));
  }
  const path = scope === 'deleted' ? '/api/auth/users/deleted' : '/api/auth/users';
  return apiRequest(`${path}?${params.toString()}`, { signal });
}

export function fetchUserModeration(userId, { beforeId, signal } = {}) {
  const page = beforeId ? `?beforeId=${encodeURIComponent(beforeId)}` : '';
  return apiRequest(`/api/auth/users/${encodeURIComponent(userId)}/moderation${page}`, { signal });
}

export function saveUserModeration(userId, command) {
  return apiRequest(`/api/auth/users/${encodeURIComponent(userId)}/moderation`, {
    method: 'PATCH',
    body: JSON.stringify(command),
  });
}

export function fetchDashboardRoles(signal) {
  return apiRequest('/api/roles', { signal });
}

export function saveDashboardRole({ id, name, permissions }) {
  return apiRequest(id ? `/api/roles/${id}` : '/api/roles', {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify({ name, permissions }),
  });
}

export function deleteDashboardRole(id) {
  return apiRequest(`/api/roles/${id}`, { method: 'DELETE' });
}

export function fetchDashboardRoleUsers(roleId, { search, page, signal }) {
  const query = new URLSearchParams({ search, page });
  return apiRequest(`/api/roles/${roleId}/users?${query}`, { signal });
}

export function setDashboardRoleAssignment(roleId, userId, assigned) {
  return apiRequest(`/api/roles/${roleId}/users/${userId}`, { method: assigned ? 'PUT' : 'DELETE' });
}

export function fetchUserDashboardRoles(userId, signal) {
  return apiRequest(`/api/roles/users/${userId}`, { signal });
}

export function updateUserDashboardRoles(userId, changes) {
  return apiRequest(`/api/roles/users/${userId}`, { method: 'PATCH', body: JSON.stringify(changes) });
}

const MIME_BY_EXTENSION = new Map(Object.entries({
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp', mp3: 'audio/mpeg', wav: 'audio/wav',
  mp4: 'video/mp4', webm: 'video/webm', m4a: 'audio/mp4', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
}));

export async function uploadMediaFile(file, { purpose, transcriptText = '' } = {}) {
  const extension = file.name.toLowerCase().split('.').at(-1);
  const defaultMimeType = MIME_BY_EXTENSION.get(extension);
  const mimeType = purpose === 'question_audio' && extension === 'webm'
    ? 'audio/webm'
    : /^(image|audio|video)\//i.test(file.type) ? file.type.toLowerCase() : defaultMimeType;
  if (!mimeType) throw new Error('Choose a supported image, audio or video file.');
  const mediaPurpose = mimeType.startsWith('image/') ? 'image' : mimeType.startsWith('video/') ? 'video' : 'question_audio';
  if (purpose && mediaPurpose !== purpose) {
    throw new Error('Choose a file that matches the selected media type.');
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

export function fetchAdminAuditLogs({ signal } = {}) {
  return apiRequest('/api/logs/admin', { signal });
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}
