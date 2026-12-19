import { passageBlankIds } from './dropdownBlanks.js';

export const DRAG_DROP_TASK = 'fill-in-the-blanks';

function markLegacyPassage(text, answers) {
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

export function readDragDropQuestion(text = '', model = {}) {
  const wordBank = model?.dragDropWordBank;
  const storedAnswers = wordBank?.answers ?? model?.answers;
  const answers = Array.isArray(storedAnswers)
    ? storedAnswers.map((word) => typeof word === 'string' ? word.trim() : '') : [];
  const choices = Array.isArray(wordBank?.choices)
    ? wordBank.choices.filter((word) => typeof word === 'string' && word.trim()).map((word) => word.trim()) : [];
  const remaining = new Map();
  for (const word of choices) remaining.set(word, (remaining.get(word) || 0) + 1);
  for (const answer of answers) {
    if (!answer) continue;
    if (remaining.get(answer)) remaining.set(answer, remaining.get(answer) - 1);
    else choices.push(answer);
  }
  return { text: markLegacyPassage(text, answers), answers, choices };
}

export function dragDropQuestionError({ text, answers }) {
  const ids = passageBlankIds(text);
  if (!ids.length) return 'Use the Blank control to place at least one blank in the passage.';
  const passage = text.replace(/\[\[[1-9]\d*\]\]/g, '');
  if (!passage.trim()) return 'Enter the passage around the blanks.';
  if (/\[\[|\]\]/.test(passage)) return 'Use the Blank control to place each blank.';
  if (new Set(ids).size !== ids.length) return 'Each blank can appear only once in the passage.';
  if (answers.length !== ids.length || answers.some((answer) => !answer)) return 'Enter a correct answer for each blank.';
  return '';
}

export function getDragDropDistractors({ answers, choices }) {
  const remainingAnswers = [...answers];
  return choices.filter((word) => {
    const index = remainingAnswers.indexOf(word);
    if (index === -1) return true;
    remainingAnswers.splice(index, 1);
    return false;
  });
}

export function getDragDropReview(breakdown) {
  const review = breakdown?.dragDropReview;
  if (typeof review?.passage === 'string' && Array.isArray(review.responses) && review.responses.length &&
    review.responses.every((entry) => typeof entry?.answer === 'string' && typeof entry?.selected === 'string')) {
    const responses = review.responses.map(({ answer, selected }) => ({ answer, selected }));
    return { passage: review.passage, responses, score: responses.filter(({ answer, selected }) => answer === selected).length, max: responses.length };
  }
  const score = review?.score ?? breakdown?.correct;
  const max = review?.max ?? breakdown?.total;
  return Number.isInteger(score) && Number.isInteger(max) && max > 0 && score >= 0 && score <= max ? { score, max } : undefined;
}
