import { PRACTICE_SKILL_GROUPS } from '../../shared/practiceTasksMeta.js';
import { getRequiredQuestionTrack } from '../question-bank/questionTracks.js';
import { MEDIA_PURPOSE_LABELS, QUESTION_MEDIA_ROOT } from './mediaUploadTargets.js';

const taskKeys = new Set(PRACTICE_SKILL_GROUPS.flatMap(({ skill, tasks }) => tasks.map(({ slug }) => `${skill}/${slug}`)));
const tracks = new Set(['academic', 'core', 'linked']);

export function questionMediaStoragePath({ skill, taskSlug, track, purpose, assetKey }) {
  if (!taskKeys.has(`${skill}/${taskSlug}`) || !tracks.has(track) || !['question_audio', 'image', 'video'].includes(purpose)
      || !/^(?:sha256|qmedia)_[a-f0-9]{64}$/.test(assetKey)) return null;
  const required = getRequiredQuestionTrack(skill, taskSlug);
  if (required && track !== required) return null;
  return `${QUESTION_MEDIA_ROOT}/${skill}/${taskSlug}/${track}/${MEDIA_PURPOSE_LABELS[purpose]}/${assetKey}`;
}

export function isQuestionMediaStoragePath(storagePath, purpose, assetKey) {
  if (typeof storagePath !== 'string') return false;
  const [root, skill, taskSlug, track] = storagePath.split('/');
  return root === QUESTION_MEDIA_ROOT && questionMediaStoragePath({ skill, taskSlug, track, purpose, assetKey }) === storagePath;
}
