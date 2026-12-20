import { PRACTICE_SKILL_GROUPS } from './practiceTasksMeta.js';

// Stored question IDs are unsigned INTs. Reserve the next range for Core views of Academic records.
export const CORE_INHERITED_ID_OFFSET = 2 ** 32;
export const MAX_QUESTION_REFERENCE_ID = CORE_INHERITED_ID_OFFSET * 2 - 1;

const taskCodes = new Map(PRACTICE_SKILL_GROUPS.flatMap(({ skill, tasks }) =>
  tasks.map(({ slug, code }) => [`${skill}/${slug}`, code]),
));

export function getQuestionReference({ id, dbId, skill, taskSlug, code }) {
  const value = dbId ?? id;
  if (!/^\d+$/.test(String(value))) return '';
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) return '';
  const taskCode = taskCodes.get(`${skill}/${taskSlug}`) || code;
  return taskCode ? `${taskCode}-${number}` : String(number);
}

export function formatQuestionReference(question) {
  const reference = getQuestionReference(question);
  return reference ? `#${reference}` : '';
}

export function parseQuestionReference(value) {
  const match = /^(?:([a-z]+)-)?(\d{1,10})$/i.exec(String(value).trim().replace(/^#/, ''));
  if (!match) return null;
  const id = Number(match[2]);
  if (!id || id > MAX_QUESTION_REFERENCE_ID) return null;
  const code = match[1]?.toUpperCase();
  const taskKeys = code ? [...taskCodes].filter(([, taskCode]) => taskCode === code).map(([key]) => key) : [];
  return code && !taskKeys.length ? null : { id, taskKeys };
}
