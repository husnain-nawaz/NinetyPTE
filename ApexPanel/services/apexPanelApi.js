import { questionDateBounds } from './questionDateBounds';
import { GENERAL_MEDIA_LIMIT, QUESTION_MEDIA_LIMIT, QUESTION_VIDEO_LIMIT, questionUploadTarget } from '../../backend/modules/media/mediaUploadTargets.js';
import { apiRequest } from './adminApiRequest';

export function fetchQuestionSummary({ signal } = {}) {
  return apiRequest('/api/questions/summary', { signal });
}

export function fetchTrackQuestions({
  track = 'academic', skill, taskSlug, questionCode, search, difficulty, status, prediction,
  duplicatesOnly, linkStatus, dateOrder, dateFrom, dateThrough, beforeId, limit = 200, page, pageSize, signal,
}) {
  const params = new URLSearchParams({ limit });
  const filters = {
    skill, taskType: taskSlug, questionCode, search, difficulty, status, prediction, duplicatesOnly, linkStatus,
    dateOrder, ...questionDateBounds(dateFrom, dateThrough), beforeId, page, pageSize,
  };
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  return apiRequest(`/api/questions/${encodeURIComponent(track)}/manage?${params.toString()}`, { signal });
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

export function trashManagedMedia(id) {
  return apiRequest(`/api/media/library/${encodeURIComponent(id)}/trash`, { method: 'POST' });
}

export function fetchMediaRecycleBin({ page, pageSize, sort, search, signal }) {
  const params = new URLSearchParams({ page, pageSize, sort, search });
  return apiRequest(`/api/media/library/recycle-bin?${params}`, { signal });
}

export function updateMediaRecycleBin({ id, restore }) {
  const path = `/api/media/library/recycle-bin/${encodeURIComponent(id)}`;
  return apiRequest(restore ? `${path}/restore` : path, { method: restore ? 'POST' : 'DELETE' });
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

export function fetchDirectoryAccount(userId, signal, section = '') {
  const path = `/api/auth/users/${encodeURIComponent(userId)}`;
  return apiRequest(section ? `${path}/${section}` : path, { signal });
}

export function updateUserWorkspaceTicket(userId, ticketId, change) {
  return apiRequest(`/api/auth/users/${encodeURIComponent(userId)}/workspace/tickets/${encodeURIComponent(ticketId)}`, {
    method: 'PATCH', body: JSON.stringify(change),
  });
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

export function fetchTrashedDashboardRoles({ signal }) {
  return apiRequest('/api/roles/recycle-bin', { signal });
}

export function restoreDashboardRole(id) {
  return apiRequest(`/api/roles/${id}/restore`, { method: 'POST' });
}

export function purgeDashboardRole(id) {
  return apiRequest(`/api/roles/recycle-bin/${id}`, { method: 'DELETE' });
}

export function fetchDashboardRoleUsers(roleId, { search, page, signal }) {
  const query = new URLSearchParams({ search, page });
  return apiRequest(`/api/roles/${roleId}/users?${query}`, { signal });
}

export function setDashboardRoleAssignment(roleId, userId, assigned, options) {
  return apiRequest(`/api/roles/${roleId}/users/${userId}`, {
    method: assigned ? 'PUT' : 'DELETE', body: options && JSON.stringify(options),
  });
}

export function fetchUserDashboardRoles(userId, signal) {
  return apiRequest(`/api/roles/users/${userId}`, { signal });
}

export function updateUserDashboardRoles(userId, changes) {
  return apiRequest(`/api/roles/users/${userId}`, { method: 'PATCH', body: JSON.stringify(changes) });
}

export const MIME_BY_EXTENSION = new Map(Object.entries({
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp', mp3: 'audio/mpeg', wav: 'audio/wav',
  mp4: 'video/mp4', webm: 'video/webm', m4a: 'audio/mp4', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
}));

export async function uploadMediaFile(file, { purpose, transcriptText = '', scope } = {}) {
  const extension = file.name.toLowerCase().split('.').at(-1);
  const defaultMimeType = MIME_BY_EXTENSION.get(extension);
  const mimeType = purpose === 'question_audio' && extension === 'webm'
    ? 'audio/webm'
    : /^(image|audio|video)\//i.test(file.type) ? file.type.toLowerCase() : defaultMimeType || 'application/octet-stream';
  const types = { image: 'image', video: 'video', audio: 'question_audio' };
  const mediaPurpose = types[mimeType.split('/')[0]] || 'resource';
  if (purpose && mediaPurpose !== purpose) {
    throw new Error('This file does not match the selected media type. Choose a matching folder or General.');
  }
  if (scope !== undefined) {
    const target = questionUploadTarget(scope);
    if (!target?.purposes.includes(mediaPurpose)) throw new Error('Choose a module that accepts this file type, or upload it to General.');
    const limit = mediaPurpose === 'video' ? QUESTION_VIDEO_LIMIT : QUESTION_MEDIA_LIMIT;
    if (file.size > limit) throw new Error(`This module allows up to ${limit / 1024 / 1024} MB per file.`);
  } else if (file.size >= GENERAL_MEDIA_LIMIT) {
    throw new Error('General accepts files smaller than 20 MB.');
  }
  const dataBase64 = await fileToDataUrl(file);
  return apiRequest('/api/media/upload', {
    method: 'POST',
    body: JSON.stringify({
      dataBase64, mimeType, purpose: mediaPurpose, transcriptText, originalName: file.name, scope,
      allowDownloadFallback: scope === undefined && !purpose,
    }),
  });
}

export function generateQuestionVoiceAudio({ text, voiceId = 'female-uk', scope }) {
  return apiRequest('/api/questions/generate-audio', {
    method: 'POST',
    body: JSON.stringify({ text, voiceId, scope }),
  });
}

export function fetchAiScoringStatus({ signal } = {}) {
  return apiRequest('/api/ai-eval/status', { signal });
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
