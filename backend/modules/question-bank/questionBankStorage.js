import { env } from '../../config/env.js';
import { getDataSource } from '../../config/database.js';
import { CORE_INHERITED_ID_OFFSET } from '../../shared/questionReference.js';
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
  return query.andWhere("CONVERT(CONCAT(q.skill, '/', q.task_slug) USING utf8mb4) COLLATE utf8mb4_unicode_ci NOT IN (:...unavailableTaskKeys)", {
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

export async function trackQueries(track, build, options) {
  return (await questionTrackQueries(track, build, options)).map(({ query }) => query);
}

export function questionTrackQueries(track, build, options) {
  const sources = track === 'core' && !sharedQuestionTable ? [true, false] : [false];
  return Promise.all(sources.map(async (inherited) => {
    const sourceTrack = inherited ? 'academic' : track;
    const { manager } = await getDataSource(bankKey(sourceTrack));
    const id = inherited ? `q.id + ${CORE_INHERITED_ID_OFFSET}` : 'q.id';
    const query = build(manager, id).addSelect(id, 'id');
    visibleInTrack(query, track, options);
    if (inherited) {
      query.andWhere(options?.includeCoreDraftLinks ? '(q.core_inherited = 1 OR q.core_link_draft = 1)' : 'q.core_inherited = 1')
        .andWhere(`NOT ${questionInRecycleBin('academic')}`);
    }
    return {
      query: query.orderBy('q.id', 'DESC'),
      manager, track, inherited, sourceBank: sharedQuestionTable ? 'shared' : sourceTrack,
    };
  }));
}
