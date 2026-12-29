import { MOCK_SKILLS } from './mockTestPlans.js';
import { fullMockPart } from './mockTestTiming.js';
import { findPracticeTaskMeta } from './practiceTasksMeta.js';
import { accountRecordingFilename, recordingAccountNumber, VOICE_RECORDING_KEY } from './recordingStorageIdentity.js';

export const MOCK_PREPARATION_DIRECTORY = 'MockTESTs-Preperation';
export const MOCK_PREPARATION_FOLDER = '/media-storage/' + MOCK_PREPARATION_DIRECTORY;
export const MOCK_PREPARATION_MODES = {
  full: 'Full Mock Tests', sectional: 'Sectional Mock Tests', timed_sectional: 'Timed Mock Tests',
};

export const isMockPreparationFolder = (value) => typeof value === 'string' &&
  (value === MOCK_PREPARATION_FOLDER || value.startsWith(MOCK_PREPARATION_FOLDER + '/'));

const clean = (value, fallback, size) => String(value ?? '').normalize('NFKD').replace(/\p{Mark}/gu, '')
  .replace(/[^a-z0-9@._-]+/gi, '_').slice(0, size).replace(/^[._-]+|[._-]+$/g, '') || fallback;
const identifier = (value) => /^[1-9]\d{0,14}$/.test(String(value));
const mockId = /^apex-mock-([a-f0-9-]{36})$/;

export function mockRecordingKey(url) {
  return typeof url === 'string' && /^\/api\/media\/voice\/voice_[1-9]\d*_[a-f0-9]{20}$/.test(url)
    ? url.split('/').at(-1) : null;
}

export function mockRecordingPath({ owner, exam, attemptId, ordinal, question }, assetKey, extension, originalOwnerId = owner.id) {
  const id = mockId.exec(exam.blueprintCode)?.[1];
  const mode = Object.hasOwn(MOCK_PREPARATION_MODES, exam.mode) && MOCK_PREPARATION_MODES[exam.mode];
  const section = exam.mode === 'full' && fullMockPart(question.skill) === 'speakingWriting'
    ? 'Speaking and Writing' : MOCK_SKILLS[question.skill];
  const student = mockOwnerFolder(owner);
  if (!mode || !section || !id || !student || !identifier(attemptId) || !identifier(question.id) ||
      !Number.isInteger(ordinal) || ordinal < 0 || VOICE_RECORDING_KEY.exec(assetKey)?.[1] !== String(originalOwnerId) ||
      !/^[a-z0-9]{2,8}$/.test(extension)) return null;
  const test = `${clean(exam.title, 'Mock_Test', 58)}_${id}`;
  const task = findPracticeTaskMeta(question.skill, question.taskSlug);
  const module = clean(task?.title, 'Module', 36);
  const label = clean(question.title || question.questionCode || task?.title, 'Question', 44);
  const file = accountRecordingFilename(`${label}_${question.id}_${clean(question.taskSlug, 'module', 36)}_Q${ordinal + 1}__${assetKey}.${extension}`, assetKey);
  return [MOCK_PREPARATION_DIRECTORY, mode, student, test, `Attempt_${attemptId}`, section, module, file].join('/');
}

export function isMockRecordingPath(relative, assetKey) {
  const match = VOICE_RECORDING_KEY.exec(assetKey);
  if (!match || typeof relative !== 'string' || relative.length > 512) return false;
  const [root, mode, student, test, attempt, section, module, file, ...extra] = relative.split('/');
  const accountFile = file && accountRecordingFilename(file, assetKey);
  return root === MOCK_PREPARATION_DIRECTORY && Object.values(MOCK_PREPARATION_MODES).includes(mode) &&
    Boolean(accountFile && !extra.length && /^[\w@.-]+$/.test(student) &&
    (accountFile === file ? /_[1-9]\d{11}$/.test(student) : student.endsWith(`_${match[1]}`)) &&
    /^[\w@.-]+_[a-f0-9-]{36}$/.test(test) && /^Attempt_[1-9]\d*$/.test(attempt) &&
    [...Object.values(MOCK_SKILLS), 'Speaking and Writing'].includes(section) && /^[\w@.-]+$/.test(module) &&
    !['.', '..'].includes(module) && /^[\w@.-]+\.[a-z0-9]{2,8}$/.test(file));
}

function mockOwnerFolder(owner) {
  const number = recordingAccountNumber(owner);
  return number ? `${clean(owner.name, 'Student', 48)}_${clean(owner.email, 'Email', 90)}_${number}` : null;
}

export function isAccountMockRecordingPath(relative, assetKey) {
  if (!isMockRecordingPath(relative, assetKey)) return false;
  const file = relative.split('/').at(-1);
  return accountRecordingFilename(file, assetKey) === file;
}

export function updateMockRecordingPath(relative, assetKey, owner) {
  if (!isMockRecordingPath(relative, assetKey)) return null;
  const student = mockOwnerFolder(owner);
  const [root, mode, , test, attempt, section, module, file] = relative.split('/');
  return student ? [root, mode, student, test, attempt, section, module, accountRecordingFilename(file, assetKey)].join('/') : null;
}
