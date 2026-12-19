export const MCQ_OPTION_IDS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const MCQ_TASKS = new Set(['multiple-choice-single', 'multiple-choice-multiple', 'highlight-correct-summary', 'select-missing-word']);

export function isMcqTask(taskSlug) {
  return MCQ_TASKS.has(taskSlug);
}

export function isReadingChoice(skill, taskSlug) {
  return skill === 'reading' && (taskSlug === 'multiple-choice-single' || taskSlug === 'multiple-choice-multiple');
}

export function isListeningMultipleChoice(skill, taskSlug) {
  return skill === 'listening' && taskSlug === 'multiple-choice-multiple';
}

export function isListeningSingleChoice(skill, taskSlug) {
  return skill === 'listening' && taskSlug === 'multiple-choice-single';
}

export function isListeningChoiceWithStem(skill, taskSlug) {
  return isListeningMultipleChoice(skill, taskSlug) || isListeningSingleChoice(skill, taskSlug);
}

export function isHighlightCorrectSummary(skill, taskSlug) {
  return skill === 'listening' && taskSlug === 'highlight-correct-summary';
}

export function isSelectMissingWord(skill, taskSlug) {
  return skill === 'listening' && taskSlug === 'select-missing-word';
}

export function isStemlessListeningChoice(skill, taskSlug) {
  return isHighlightCorrectSummary(skill, taskSlug) || isSelectMissingWord(skill, taskSlug);
}

export function getListeningChoiceStem(modelAnswer, legacyPrompt) {
  return (typeof modelAnswer?.stem === 'string' && modelAnswer.stem.trim()) ||
    (typeof legacyPrompt === 'string' && legacyPrompt.trim()) || '';
}

export function mcqOptionsError(options, singleChoice, { requireLetterIds = false } = {}) {
  if (!Array.isArray(options) || options.length < 2 || options.length > MCQ_OPTION_IDS.length) {
    return `Enter between 2 and ${MCQ_OPTION_IDS.length} answer options.`;
  }
  if (options.some(option => typeof option?.id !== 'string' || !option.id.trim() ||
    typeof option.label !== 'string' || !option.label.trim() || typeof option.correct !== 'boolean')) {
    return 'Provide text and a correct answer setting for each option.';
  }
  if (requireLetterIds && options.some(option => !MCQ_OPTION_IDS.includes(option.id))) {
    return `Use the letters ${MCQ_OPTION_IDS[0]} through ${MCQ_OPTION_IDS.at(-1)} for the answer options.`;
  }
  if (new Set(options.map(option => option.id)).size !== options.length) return 'Each option needs a unique label letter.';
  const correctCount = options.filter(option => option.correct).length;
  if (singleChoice && correctCount !== 1) return 'Select one correct answer.';
  if (!singleChoice && !correctCount) return 'Check at least one correct answer.';
  return '';
}
