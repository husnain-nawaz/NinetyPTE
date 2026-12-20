import { env } from '../../config/env.js';

const { qAcad, qCore } = env.databases;
export const sharedQuestionTable = qAcad.host === qCore.host && qAcad.port === qCore.port && qAcad.database === qCore.database;

export function bankKey(track) {
  return track === 'core' ? 'qCore' : 'qAcad';
}

export function questionInRecycleBin(track) {
  const recycleTrack = track === 'core' ? 'core' : 'academic';
  return `EXISTS (SELECT 1 FROM question_recycle_bin bin WHERE bin.question_id = q.id AND bin.track = '${recycleTrack}')`;
}

export function visibleInTrack(query, track) {
  if (sharedQuestionTable) {
    query.andWhere("(q.published_tracks IS NULL OR q.published_tracks IN (:track, 'both'))", { track });
  }
  return query.andWhere(`NOT ${questionInRecycleBin(track)}`);
}
