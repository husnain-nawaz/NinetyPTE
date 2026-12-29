import { PRACTICE_SKILL_GROUPS, QUESTION_TRACK_LABELS } from '../../shared/practiceTasksMeta.js';
import { accountRecordingFilename, recordingAccountNumber, VOICE_RECORDING_KEY } from '../../shared/recordingStorageIdentity.js';

export const USER_PRACTICE_DIRECTORY = 'USER-Practice';
export const USER_PRACTICE_FOLDER = '/media-storage/' + USER_PRACTICE_DIRECTORY;
export const isUserPracticeFolder = (value) => typeof value === 'string' &&
  (value === USER_PRACTICE_FOLDER || value.startsWith(USER_PRACTICE_FOLDER + '/'));
export const isVoiceRecordingKey = (value) => typeof value === 'string' && VOICE_RECORDING_KEY.test(value);
const label = (value, fallback, limit) => String(value ?? '').normalize('NFKD').replace(/\p{Mark}/gu, '')
  .replace(/[^a-z0-9@._-]+/gi, '_').slice(0, limit).replace(/^[._-]+|[._-]+$/g, '') || fallback;

export function isLegacyPracticeRecordingPath(relative, assetKey) {
  if (typeof relative !== 'string' || !isVoiceRecordingKey(assetKey)) return false;
  const parts = relative.replaceAll('\\', '/').split('/');
  const file = parts.pop();
  return parts.length >= 1 && parts.every((part) => /^[\w-]+$/.test(part)) &&
    /^[a-z0-9]{2,8}$/.test(file.slice(assetKey.length + 1)) && file.startsWith(`${assetKey}.`);
}

export function practiceRecordingPath({ owner, track, skill, taskSlug, question, originalOwnerId = owner.id }, assetKey, extension) {
  const group = PRACTICE_SKILL_GROUPS.find((entry) => entry.skill === skill);
  const task = group?.tasks.find(({ slug }) => slug === taskSlug);
  const user = practiceOwnerFolder(owner);
  if (!task || !user || !Object.hasOwn(QUESTION_TRACK_LABELS, track) ||
      VOICE_RECORDING_KEY.exec(assetKey)?.[1] !== String(originalOwnerId) || !/^[a-z0-9]{2,8}$/.test(extension)) return null;

  const title = label(question?.title, 'Question', 55);
  const reference = label(question?.id ?? question?.questionCode, 'Unknown', 32);
  const module = label(task.title, 'Module', 48);
  const file = accountRecordingFilename(`${title}_${track}-${reference}_${module}__${assetKey}.${extension}`, assetKey);
  return [USER_PRACTICE_DIRECTORY, user, group.label, task.title, file].join('/');
}

export function isPracticeRecordingPath(relative, assetKey) {
  if (!isVoiceRecordingKey(assetKey) || typeof relative !== 'string' || relative.length > 512) return false;
  const [root, owner, skill, module, filename, ...extra] = relative.split('/');
  const group = PRACTICE_SKILL_GROUPS.find(({ label }) => label === skill);
  const accountFile = filename && accountRecordingFilename(filename, assetKey);
  return root === USER_PRACTICE_DIRECTORY && !extra.length &&
    Boolean(group?.tasks.some(({ title }) => title === module)) &&
    Boolean(accountFile && /^[\w@.-]+\.[a-z0-9]{2,8}$/.test(filename) &&
      (accountFile === filename
        ? /^[\w@.-]+_[1-9]\d{11}_[\w@.-]+$/.test(owner)
        : /^[\w@.-]+_[1-9]\d{0,9}_[\w@.-]+$/.test(owner)));
}

function practiceOwnerFolder(owner) {
  const number = recordingAccountNumber(owner);
  return number ? `${label(owner.name, 'Student', 48)}_${number}_${label(owner.email, 'Email', 86)}` : null;
}

export function isAccountPracticeRecordingPath(relative, assetKey) {
  if (!isPracticeRecordingPath(relative, assetKey)) return false;
  const file = relative.split('/').at(-1);
  return accountRecordingFilename(file, assetKey) === file;
}

export function updatePracticeRecordingPath(relative, assetKey, owner) {
  if (!isPracticeRecordingPath(relative, assetKey)) return null;
  const folder = practiceOwnerFolder(owner);
  const [root, , skill, module, filename] = relative.split('/');
  return folder ? [root, folder, skill, module, accountRecordingFilename(filename, assetKey)].join('/') : null;
}
