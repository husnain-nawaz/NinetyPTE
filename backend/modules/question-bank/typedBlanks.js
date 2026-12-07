import { passageBlankIds } from './dropdownBlanks.js';

export const TYPED_BLANKS_TASK = 'fill-in-the-blanks';

export function isListeningTypedBlanks(skill, taskSlug) {
  return skill === 'listening' && taskSlug === TYPED_BLANKS_TASK;
}

function markLegacyTypedPassage(text, answers) {
  if (passageBlankIds(text).length || !answers.length) return text;
  let remaining = text;
  let marked = '';
  for (const [index, answer] of answers.entries()) {
    if (!answer) return text;
    const escaped = answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = remaining.match(new RegExp(`_{2,}|\\[${escaped}\\]`, 'iu')) ||
      remaining.match(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu'));
    if (!match) return text;
    marked += remaining.slice(0, match.index) + `[[${index + 1}]]`;
    remaining = remaining.slice(match.index + match[0].length);
  }
  return marked + remaining;
}

export function readTypedBlanksQuestion(text = '', model = {}) {
  const storedAnswers = model?.answers ?? model?.typedBlanksAnswers;
  const answers = Array.isArray(storedAnswers)
    ? storedAnswers.map((word) => (typeof word === 'string' ? word.trim() : ''))
    : [];
  return { text: markLegacyTypedPassage(text, answers), answers };
}

export function typedBlanksQuestionError({ text, answers }) {
  const ids = passageBlankIds(text);
  if (!ids.length) return 'Use the Blank control to place at least one blank in the passage.';
  const passage = text.replace(/\[\[[1-9]\d*\]\]/g, '');
  if (!passage.trim()) return 'Enter the passage around the blanks.';
  if (/\[\[|\]\]/.test(passage)) return 'Use the Blank control to place each blank.';
  if (new Set(ids).size !== ids.length) return 'Each blank can appear only once in the passage.';
  if (answers.length !== ids.length || answers.some((answer) => !answer)) {
    return 'Enter a correct answer for each blank.';
  }
  return '';
}

export function buildTypedBlanksTranscript(text = '', answers = []) {
  const ids = passageBlankIds(text);
  if (!ids.length) return String(text || '').trim();
  const byId = new Map(ids.map((id, index) => [id, String(answers[index] || '').trim()]));
  return String(text || '').replace(/\[\[([1-9]\d*)\]\]/g, (marker, id) => byId.get(id) || marker).trim();
}

export function getTypedBlanksReview(breakdown) {
  const review = breakdown?.typedBlanksReview;
  if (
    typeof review?.passage === 'string' &&
    Array.isArray(review.responses) &&
    review.responses.length &&
    review.responses.every((entry) => typeof entry?.answer === 'string' && typeof entry?.selected === 'string')
  ) {
    const responses = review.responses.map(({ answer, selected, correct }) => ({
      answer,
      selected,
      correct: typeof correct === 'boolean'
        ? correct
        : selected.trim().toLowerCase() === answer.trim().toLowerCase(),
    }));
    return {
      passage: review.passage,
      audioUrl: review.audioUrl || '',
      responses,
      score: responses.filter((entry) => entry.correct).length,
      max: responses.length,
    };
  }
  const score = review?.score ?? breakdown?.correct;
  const max = review?.max ?? breakdown?.total;
  return Number.isInteger(score) && Number.isInteger(max) && max > 0 && score >= 0 && score <= max
    ? { score, max }
    : undefined;
}
