import { resolvePracticeTask } from '../../practice-arena/practiceTaskCatalog.js';
import { getQuestionReference, parseQuestionReference } from '../../../backend/shared/questionReference.js';

export const SKILL_THEME = {
  speaking: {
    label: 'Speaking',
    text: 'text-[#eb8c44]',
    border: 'border-[#eb8c44]',
    badgeBg: 'bg-[#f08a4b]',
  },
  writing: {
    label: 'Writing',
    text: 'text-[#4ea5f5]',
    border: 'border-[#4ea5f5]',
    badgeBg: 'bg-[#4ea5f5]',
  },
  reading: {
    label: 'Reading',
    text: 'text-[#36c959]',
    border: 'border-[#36c959]',
    badgeBg: 'bg-[#36c959]',
  },
  listening: {
    label: 'Listening',
    text: 'text-[#12487a]',
    border: 'border-[#12487a]',
    badgeBg: 'bg-[#12487a]',
  },
};

const ACADEMIC_MODULES = [
  {
    skill: 'speaking',
    items: [
      { key: 'speaking/read-aloud', label: 'READ ALOUD' },
      { key: 'speaking/repeat-sentence', label: 'REPEAT SENTENCE' },
      { key: 'speaking/describe-image', label: 'DESCRIBE IMAGE' },
      { key: 'speaking/retell-lecture', label: 'RE-TELL LECTURE' },
      { key: 'speaking/answer-short-question', label: 'ANSWER SHORT QUESTION' },
      { key: 'speaking/summarize-group-discussion', label: 'SUMMARIZE GROUP DISCUSSION' },
      { key: 'speaking/respond-to-a-situation', label: 'RESPOND TO A SITUATION' },
    ],
  },
  {
    skill: 'writing',
    items: [
      { key: 'writing/summarize-written-text', label: 'SUMMARIZE WRITTEN TEXT' },
      { key: 'writing/write-essay', label: 'WRITE ESSAY' },
    ],
  },
  {
    skill: 'reading',
    items: [
      { key: 'reading/reading-writing-fill-in-the-blanks', label: 'FILL IN THE BLANKS (DROPDOWN)' },
      { key: 'reading/multiple-choice-multiple', label: 'MCQ - MULTIPLE' },
      { key: 'reading/reorder-paragraphs', label: 'RE-ORDER PARAGRAPH' },
      { key: 'reading/fill-in-the-blanks', label: 'FILL IN THE BLANKS (DRAG & DROP)' },
      { key: 'reading/multiple-choice-single', label: 'MCQ - SINGLE' },
    ],
  },
  {
    skill: 'listening',
    items: [
      { key: 'listening/summarize-spoken-text', label: 'SUMMARIZE SPOKEN TEXT' },
      { key: 'listening/multiple-choice-multiple', label: 'MCQ - MULTIPLE' },
      { key: 'listening/fill-in-the-blanks', label: 'FILL IN THE BLANKS' },
      { key: 'listening/highlight-correct-summary', label: 'HIGHLIGHT CORRECT SUMMARY' },
      { key: 'listening/multiple-choice-single', label: 'MCQ - SINGLE' },
      { key: 'listening/select-missing-word', label: 'SELECT MISSING WORDS' },
      { key: 'listening/highlight-incorrect-words', label: 'HIGHLIGHT INCORRECT WORDS' },
      { key: 'listening/write-from-dictation', label: 'WRITE FROM DICTATION' },
    ],
  },
];

const CORE_MODULES = [
  {
    skill: 'speaking',
    items: [
      { key: 'speaking/read-aloud', label: 'READ ALOUD' },
      { key: 'speaking/repeat-sentence', label: 'REPEAT SENTENCE' },
      { key: 'speaking/describe-image', label: 'DESCRIBE IMAGE' },
      { key: 'speaking/respond-to-a-situation', label: 'RESPOND TO A SITUATION' },
      { key: 'speaking/answer-short-question', label: 'ANSWER SHORT QUESTION' },
    ],
  },
  {
    skill: 'writing',
    items: [
      { key: 'writing/summarize-written-text', label: 'SUMMARIZE WRITTEN TEXT' },
      { key: 'writing/write-email', label: 'WRITE EMAIL' },
    ],
  },
  {
    skill: 'reading',
    items: ACADEMIC_MODULES[2].items,
  },
  {
    skill: 'listening',
    items: ACADEMIC_MODULES[3].items.filter(
      (item) => item.key !== 'listening/highlight-correct-summary'
    ),
  },
];

export function getSearchModuleColumns(isCoreMode = false) {
  return isCoreMode ? CORE_MODULES : ACADEMIC_MODULES;
}

export function resolveSearchTaskMeta(taskKey = 'speaking/read-aloud', isCoreMode = false) {
  const [skill = 'speaking', taskSlug = 'read-aloud'] = String(taskKey).split('/');
  return resolvePracticeTask(skill, taskSlug, isCoreMode);
}

/**
 * Merges live database questions ahead of deterministic catalog items without duplicates.
 */
export function buildMergedSearchQuestions(_taskMeta, dbRows = []) {
  return Array.isArray(dbRows) ? dbRows : [];
}

/**
 * Filters questions live by ID/code, title, or prompt/transcript snippet.
 */
export function filterSearchQuestions(questions = [], query = '') {
  const normalized = String(query || '').trim().toLowerCase().replace(/^#/, '');
  if (!normalized) return questions;
  const exactReference = Boolean(parseQuestionReference(normalized)?.taskKeys.length);

  return questions.filter((q) => {
    const reference = getQuestionReference(q).toLowerCase();
    if (exactReference) return reference === normalized;
    const idText = String(q.id || '').toLowerCase();
    const titleText = String(q.title || '').toLowerCase();
    const snippetText = String(q.contentSnippet || q.transcriptText || '').toLowerCase();
    return (
      idText.includes(normalized) ||
      reference.includes(normalized) ||
      titleText.includes(normalized) ||
      snippetText.includes(normalized)
    );
  });
}
