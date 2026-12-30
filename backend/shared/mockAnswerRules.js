import { passageBlankIds } from '../modules/question-bank/dropdownBlanks.js';

export const MOCK_ANSWER_REQUIRED = 'Give a response before moving to the next question.';

export const MOCK_SPEAKING_TIMING = {
  'read-aloud': [35, 35],
  'describe-image': [25, 40],
  'repeat-sentence': [0, 15],
  'answer-short-question': [0, 10],
  'retell-lecture': [10, 40],
  'respond-to-a-situation': [10, 40],
  'summarize-group-discussion': [10, 120],
};

function hasText(value) {
  return typeof value === 'string' && Boolean(value.trim());
}

export function hasPublishedMockAnswer(question, answer) {
  if (!question || !answer) return false;
  if (question.skill === 'speaking') return hasText(answer.audioBase64) || hasText(answer.recordingUrl);
  if (question.skill === 'writing' || ['summarize-spoken-text', 'write-from-dictation'].includes(question.taskSlug)) {
    return hasText(answer.responseText);
  }
  if (question.options) return question.options.some(({ id }) => answer.selectedChoices?.includes(id));
  if (question.paragraphs) return question.paragraphs.some(({ id }) => answer.reorderTargetIds?.includes(id));
  if (question.dropdown) return question.dropdown.some(({ id, options }) => options.includes(answer.dropdownSelections?.[id]));
  if (question.tokens) {
    return (answer.highlightedWords ?? []).some((index) => Number.isInteger(index) && index >= 0 && index < question.tokens.length);
  }
  if (question.choices || question.editorMode === 'blanks-typed') {
    return passageBlankIds(question.passage).some((_, index) => question.choices
      ? question.choices.includes(answer.blankSelections?.[index])
      : hasText(answer.blankSelections?.[index]));
  }
  return false;
}
