import { PRACTICE_SKILL_GROUPS } from '../../shared/practiceTasksMeta.js';
import { getRequiredQuestionTrack } from '../question-bank/questionTracks.js';

const taskKeys = new Set(PRACTICE_SKILL_GROUPS.flatMap(({ skill, tasks }) => tasks.map(({ slug }) => `${skill}/${slug}`)));
const mediaKinds = { question_audio: 'audio', image: 'images', video: 'videos' };
const tracks = new Set(['academic', 'core', 'linked']);

export function questionMediaStoragePath({ skill, taskSlug, track, purpose, assetKey }) {
  if (!taskKeys.has(`${skill}/${taskSlug}`) || !tracks.has(track) || !Object.hasOwn(mediaKinds, purpose)
      || !/^sha256_[a-f0-9]{64}$/.test(assetKey)) return null;
  const required = getRequiredQuestionTrack(skill, taskSlug);
  if (required && track !== required) return null;
  return `question-media/${skill}/${taskSlug}/${track}/${mediaKinds[purpose]}/${assetKey}`;
}

export function isQuestionMediaStoragePath(storagePath, purpose, assetKey) {
  if (typeof storagePath !== 'string') return false;
  const [root, skill, taskSlug, track] = storagePath.split('/');
  return root === 'question-media' && questionMediaStoragePath({ skill, taskSlug, track, purpose, assetKey }) === storagePath;
}
