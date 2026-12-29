import { PRACTICE_SKILL_GROUPS, QUESTION_TRACK_LABELS } from '../../shared/practiceTasksMeta.js';

export const USER_PRACTICE_DIRECTORY = 'USER-Practice';
export const USER_PRACTICE_FOLDER = '/media-storage/' + USER_PRACTICE_DIRECTORY;
export const isUserPracticeFolder = (value) => typeof value === 'string' &&
  (value === USER_PRACTICE_FOLDER || value.startsWith(USER_PRACTICE_FOLDER + '/'));
const voiceKey = /^voice_([1-9]\d*)_[a-f0-9]{20}$/;
export const isVoiceRecordingKey = (value) => typeof value === 'string' && voiceKey.test(value);
const label = (value, fallback, limit) => String(value ?? '').normalize('NFKD').replace(/\p{Mark}/gu, '')
  .replace(/[^a-z0-9@._-]+/gi, '_').slice(0, limit).replace(/^[._-]+|[._-]+$/g, '') || fallback;

export function isLegacyPracticeRecordingPath(relative, assetKey) {
  if (typeof relative !== 'string' || !voiceKey.test(assetKey)) return false;
  const parts = relative.replaceAll('\\', '/').split('/');
  const file = parts.pop();
  return parts.length >= 1 && parts.every((part) => /^[\w-]+$/.test(part)) &&
    /^[a-z0-9]{2,8}$/.test(file.slice(assetKey.length + 1)) && file.startsWith(`${assetKey}.`);
}

export function practiceRecordingPath({ owner, track, skill, taskSlug, question, originalOwnerId = owner.id }, assetKey, extension) {
  const group = PRACTICE_SKILL_GROUPS.find((entry) => entry.skill === skill);
  const task = group?.tasks.find(({ slug }) => slug === taskSlug);
  const ownerId = String(owner.id);
  if (!task || !Object.hasOwn(QUESTION_TRACK_LABELS, track) || !/^[1-9]\d*$/.test(ownerId) ||
      voiceKey.exec(assetKey)?.[1] !== String(originalOwnerId) || !/^[a-z0-9]{2,8}$/.test(extension)) return null;

  const user = `${label(owner.name, 'Student', 48)}_${ownerId}_${label(owner.email, 'Email', 86)}`;
  const title = label(question?.title, 'Question', 55);
  const reference = label(question?.id ?? question?.questionCode, 'Unknown', 32);
  const module = label(task.title, 'Module', 48);
  const file = `${title}_${track}-${reference}_${module}__${assetKey}.${extension}`;
  return [USER_PRACTICE_DIRECTORY, user, group.label, task.title, file].join('/');
}

export function isPracticeRecordingPath(relative, assetKey) {
  const match = voiceKey.exec(assetKey);
  if (!match || typeof relative !== 'string' || relative.length > 512) return false;
  const [root, owner, skill, module, filename, ...extra] = relative.split('/');
  const group = PRACTICE_SKILL_GROUPS.find(({ label }) => label === skill);
  return root === USER_PRACTICE_DIRECTORY && !extra.length &&
    /^[\w@.-]+_[1-9]\d*_[\w@.-]+$/.test(owner) && Boolean(group?.tasks.some(({ title }) => title === module)) &&
    Boolean(filename && /^[\w@.-]+\.[a-z0-9]{2,8}$/.test(filename) &&
      filename.slice(0, filename.lastIndexOf('.')).endsWith(`__${assetKey}`));
}
