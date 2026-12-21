import { isDeepStrictEqual } from 'node:util';
import { parseJsonColumn } from '../../../shared/jsonUtils.js';
import { questionArchiveName } from '../../../shared/questionExport.js';
import { CORE_INHERITED_ID_OFFSET, getQuestionReference } from '../../../shared/questionReference.js';

const TRACK_METADATA = new Set(['id', 'question_code', 'created_at', 'is_active', 'published_tracks', 'core_inherited', 'core_link_draft']);
const JSON_FIELDS = new Set(['prompt_document_json', 'model_answer_json']);

function questionContent({ record, tags }) {
  const columns = Object.fromEntries(Object.entries(record)
    .filter(([key]) => !TRACK_METADATA.has(key))
    .map(([key, value]) => [key, JSON_FIELDS.has(key) ? parseJsonColumn(value, value) : value]));
  return { columns, tags: tags.map(({ tag_name }) => tag_name).sort() };
}

function questionCode({ record }) {
  return record.question_code?.toLowerCase();
}

export function describeArchiveQuestion({ record, track, inherited, sourceBank }) {
  const id = Number(record.id) + (inherited ? CORE_INHERITED_ID_OFFSET : 0);
  const skill = record.skill;
  const taskSlug = record.task_slug;
  const reference = getQuestionReference({ id, skill, taskSlug });
  const status = Number(record.is_active) && !(track === 'core' && Number(record.core_link_draft)) ? 'published' : 'draft';
  return { id, questionCode: record.question_code, reference, status, track, skill, taskSlug, sourceBank };
}

export function indexArchiveCounterparts(counterparts) {
  const byCode = new Map();
  for (const candidate of counterparts) {
    const code = questionCode(candidate);
    if (!code) continue;
    if (!byCode.has(code)) byCode.set(code, []);
    byCode.get(code).push(candidate);
  }
  return byCode;
}

export function linkedArchiveQuestion(question, counterpartsByCode) {
  const candidates = counterpartsByCode.get(questionCode(question));
  if (!candidates?.length) return null;

  const content = questionContent(question);
  const matches = candidates.filter((candidate) => isDeepStrictEqual(content, questionContent(candidate)));
  const shared = matches.find(({ sourceBank, record }) => sourceBank === question.sourceBank && record.id === question.record.id);
  const match = shared ?? matches[0];
  if (!match) return null;

  const details = describeArchiveQuestion(match);
  // Point to the full ZIP, where this entry always has a question.json.
  return {
    ...details,
    relationship: shared ? 'shared-record' : 'matching-copy',
    archiveName: questionArchiveName(details),
    archivePath: `questions/${details.reference}/question.json`,
  };
}
