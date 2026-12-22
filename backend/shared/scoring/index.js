import { academicRules } from './academic/rules.js';
import { coreRules } from './core/rules.js';

export const scoringSkillNames = { S: 'Speaking', W: 'Writing', R: 'Reading', L: 'Listening' };

export function getScoringRule(track, skill, taskSlug) {
  const rules = track === 'academic' ? academicRules : track === 'core' ? coreRules : null;
  const key = `${skill}/${taskSlug}`;
  return rules && Object.hasOwn(rules, key) ? rules[key] : null;
}

export function getScoreTraits(rule) {
  if (rule?.writingTraits) {
    return rule.writingTraits.map(([key, label, max]) => ({ key, label, max }));
  }
  if (rule?.form) {
    return [
      { key: 'content', label: 'Content', max: rule.content },
      { key: 'form', label: 'Form', max: rule.form.points },
      { key: 'grammar', label: 'Grammar', max: 2 },
      { key: 'vocabulary', label: 'Vocabulary', max: 2 },
      ...(rule.spelling ? [{ key: 'spelling', label: 'Spelling', max: 2 }] : []),
    ];
  }
  if (!rule?.spoken?.content) return [];
  const { label = 'Content', content, mode } = rule.spoken;
  return [
    { key: 'content', label, max: content },
    ...(mode === 'short' ? [] : [
      { key: 'pronunciation', label: 'Pronunciation', max: 5 },
      { key: 'fluency', label: 'Oral Fluency', max: 5 },
    ]),
  ];
}

export function describeResponseFormat({ fullMin, fullMax, sentences }) {
  return `${fullMin}–${fullMax} words in ${sentences === 1 ? 'one complete sentence' : 'well-punctuated prose'}`;
}

export function checkResponseForm(responseText, form) {
  const text = responseText.trim();
  const wordCount = text ? text.split(/\s+/u).length : 0;
  const format = describeResponseFormat(form);
  const allCaps = text === text.toUpperCase() && text !== text.toLowerCase();
  const bulletList = text.split(/\r?\n/u).filter((line) => line.trim()).every((line) => /^\s*(?:[-*•▪]|\d+[.)])\s/u.test(line));
  if (wordCount < form.min || wordCount > form.max || allCaps || bulletList || !/[.!?]/u.test(text)) {
    return { score: 0, feedback: `Write ${format}. The response must have ${form.min}–${form.max} words to earn credit.` };
  }
  if (form.sentences === 1) {
    const prose = text.replace(/\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|e\.g|i\.e)\.(?=\s)/giu, (word) => word.replaceAll('.', ''));
    const sentences = new Intl.Segmenter('en', { granularity: 'sentence' }).segment(prose);
    if ([...sentences].length !== 1 || !/\.[”’"')\]]*$/u.test(text)) {
      return { score: 0, feedback: `Write ${format} and end it with a full stop.` };
    }
  }
  if (wordCount < form.fullMin || wordCount > form.fullMax) {
    return { score: 1, feedback: `Aim for ${format} to earn full Form credit.` };
  }
  return { score: form.points, feedback: `Your answer meets the target of ${format}.` };
}
