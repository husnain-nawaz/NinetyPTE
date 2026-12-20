import { env } from '../../config/env.js';
import { getUnavailableQuestionTaskKeys } from './questionTracks.js';

const { qAcad, qCore } = env.databases;
export const sharedQuestionTable = qAcad.host === qCore.host && qAcad.port === qCore.port && qAcad.database === qCore.database;

export function bankKey(track) {
  return track === 'core' ? 'qCore' : 'qAcad';
}

export function questionInRecycleBin(track) {
  const recycleTrack = track === 'core' ? 'core' : 'academic';
  return `EXISTS (SELECT 1 FROM question_recycle_bin bin WHERE bin.question_id = q.id AND bin.track = '${recycleTrack}')`;
}

export function restrictQuestionTasksToTrack(query, track, options) {
  const unavailableTaskKeys = getUnavailableQuestionTaskKeys(track, options);
  if (!unavailableTaskKeys.length) return query;
  return query.andWhere("CONCAT(q.skill, '/', q.task_slug) NOT IN (:...unavailableTaskKeys)", {
    unavailableTaskKeys,
  });
}

export function visibleInTrack(query, track, { includeCoreDraftLinks = false } = {}) {
  if (sharedQuestionTable) {
    const draftMembership = track === 'core' && includeCoreDraftLinks ? ' OR q.core_link_draft = 1' : '';
    query.andWhere(`(q.published_tracks IS NULL OR q.published_tracks IN (:track, 'both')${draftMembership})`, { track });
  }
  if (track === 'core' && !includeCoreDraftLinks) query.andWhere('q.core_link_draft = 0');
  restrictQuestionTasksToTrack(query, track);
  return query.andWhere(`NOT ${questionInRecycleBin(track)}`);
}
