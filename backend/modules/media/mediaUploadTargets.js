import { PRACTICE_SKILL_GROUPS, QUESTION_TRACK_LABELS } from '../../shared/practiceTasksMeta.js';
import { getRequiredQuestionTrack } from '../question-bank/questionTracks.js';
import { getOptionalQuestionMediaTypes } from '../question-bank/questionVisuals.js';

export const GENERAL_MEDIA_LIMIT = 20 * 1024 * 1024;
export const QUESTION_MEDIA_LIMIT = 8 * 1024 * 1024;
export const QUESTION_VIDEO_LIMIT = 24 * 1024 * 1024;
export const MEDIA_PURPOSE_LABELS = { image: 'images', question_audio: 'audio', video: 'videos', resource: 'files' };
export const MEDIA_TRACK_LABELS = { ...QUESTION_TRACK_LABELS, linked: 'Linked Academic & Core' };
export const GENERAL_MEDIA_FOLDER = 'general';
export const QUESTION_MEDIA_ROOT = 'question-media';

export const QUESTION_UPLOAD_MODULES = PRACTICE_SKILL_GROUPS.flatMap(({ skill, label: skillLabel, tasks }) => tasks.flatMap((task) => {
  const optionalVisuals = getOptionalQuestionMediaTypes(skill, task.slug);
  const purposes = [
    ...(task.supportsAudio ? ['question_audio'] : []),
    ...(task.supportsImage || optionalVisuals ? ['image'] : []),
    ...(optionalVisuals ? ['video'] : []),
  ];
  if (!purposes.length) return [];
  const requiredTrack = getRequiredQuestionTrack(skill, task.slug);
  return [{
    key: `${skill}/${task.slug}`,
    skillLabel,
    title: task.title,
    purposes,
    tracks: requiredTrack ? [requiredTrack] : Object.keys(MEDIA_TRACK_LABELS),
  }];
}));

const modules = new Map(QUESTION_UPLOAD_MODULES.map((module) => [module.key, module]));

export function questionUploadTarget(scope) {
  if (typeof scope !== 'string') return null;
  const [skill, taskSlug, track] = scope.split('/');
  const module = modules.get(`${skill}/${taskSlug}`);
  if (!module?.tracks.includes(track) || scope !== `${module.key}/${track}`) return null;
  return { ...module, track, folder: `${QUESTION_MEDIA_ROOT}/${scope}` };
}

export function questionUploadFolder(folderId) {
  const [, source, root, skill, taskSlug, track, kind, ...rest] = String(folderId || '').split('/');
  if (source !== 'media-storage' || root !== QUESTION_MEDIA_ROOT || rest.length) return null;
  const module = modules.get(`${skill}/${taskSlug}`);
  if (!module || (track && !module.tracks.includes(track))) return null;
  const purpose = module.purposes.find((type) => MEDIA_PURPOSE_LABELS[type] === kind);
  if (kind && !purpose) return null;
  return { moduleKey: module.key, track, purpose };
}
