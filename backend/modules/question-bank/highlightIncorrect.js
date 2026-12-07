export const HIW_TASK = 'highlight-incorrect-words';

export function isHighlightIncorrectTask(skill, taskSlug) {
  return skill === 'listening' && taskSlug === HIW_TASK;
}

export function normalizeHiwWord(word = '') {
  return String(word || '')
    .trim()
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');
}

export function splitHiwToken(token = '') {
  const match = String(token || '').match(/^([^\p{L}\p{N}']*)(.*?)([^\p{L}\p{N}']*)$/u);
  if (!match) return { prefix: '', word: token, suffix: '' };
  return { prefix: match[1] || '', word: match[2] || token, suffix: match[3] || '' };
}

export function tokenizeHiwPassage(text = '') {
  return String(text || '').trim().split(/\s+/).filter(Boolean);
}

export function readHighlightIncorrectQuestion(text = '', model = {}) {
  const hiw = model?.highlightIncorrectWords || {};
  const rawText = String(hiw.text || text || '').trim();
  const tokens = tokenizeHiwPassage(rawText);

  let targets = [];
  if (Array.isArray(hiw.targets) && hiw.targets.length) {
    const seen = new Set();
    targets = hiw.targets
      .filter((entry) => Number.isInteger(entry?.index) && entry.index >= 0 && entry.index < tokens.length)
      .filter((entry) => {
        if (seen.has(entry.index)) return false;
        seen.add(entry.index);
        return true;
      })
      .map((entry) => {
        const { word } = splitHiwToken(tokens[entry.index]);
        return {
          index: entry.index,
          wrong: String(entry.wrong || word || '').trim() || word,
          right: String(entry.right || '').trim(),
        };
      })
      .sort((a, b) => a.index - b.index);
  } else if (Array.isArray(hiw.incorrect) && hiw.incorrect.length) {
    const usedIndices = new Set();
    const replacements = Array.isArray(hiw.replacements) ? hiw.replacements : [];
    hiw.incorrect.forEach((rawWord, listIdx) => {
      const targetNorm = normalizeHiwWord(rawWord);
      if (!targetNorm) return;
      const foundIdx = tokens.findIndex(
        (tok, idx) => !usedIndices.has(idx) && normalizeHiwWord(tok) === targetNorm
      );
      if (foundIdx >= 0) {
        usedIndices.add(foundIdx);
        const { word } = splitHiwToken(tokens[foundIdx]);
        const spokenRight = typeof replacements[listIdx] === 'string'
          ? replacements[listIdx].trim()
          : typeof hiw.replacements?.[foundIdx] === 'string'
            ? hiw.replacements[foundIdx].trim()
            : '';
        targets.push({ index: foundIdx, wrong: word || String(rawWord).trim(), right: spokenRight });
      }
    });
    targets.sort((a, b) => a.index - b.index);
  }

  const incorrect = targets.length
    ? targets.map((t) => normalizeHiwWord(t.wrong)).filter(Boolean)
    : Array.isArray(hiw.incorrect)
      ? hiw.incorrect.map(normalizeHiwWord).filter(Boolean)
      : [];

  return { text: rawText, tokens, targets, incorrect };
}

export function highlightIncorrectQuestionError({ text, targets = [], incorrect = [] }) {
  if (!String(text || '').trim()) return 'Enter the transcription passage shown to students.';
  if (!targets.length && !incorrect.length) {
    return 'Click or enter at least one incorrect word in the passage.';
  }
  return '';
}

export function buildHiwQuestionSegments(tokens = [], targets = []) {
  const byIndex = new Map(targets.map((t) => [t.index, t]));
  const segments = [];
  let buffer = '';

  tokens.forEach((token, idx) => {
    const target = byIndex.get(idx);
    if (!target) {
      buffer += (buffer ? ' ' : '') + token;
      return;
    }
    const { prefix, word, suffix } = splitHiwToken(token);
    const before = (buffer ? `${buffer} ` : '') + prefix;
    if (before) segments.push({ text: before });
    segments.push({ wrong: target.wrong || word, right: target.right || '' });
    buffer = suffix;
  });

  if (buffer) segments.push({ text: buffer });
  return segments;
}

export function buildHiwSpokenTranscript(tokens = [], targets = []) {
  const byIndex = new Map(targets.map((t) => [t.index, t]));
  return tokens
    .map((token, idx) => {
      const target = byIndex.get(idx);
      if (!target || !target.right) return token;
      const { prefix, suffix } = splitHiwToken(token);
      return `${prefix}${target.right}${suffix}`;
    })
    .join(' ')
    .trim();
}

export function getHiwReview(breakdown) {
  const review = breakdown?.hiwReview;
  if (
    review &&
    Array.isArray(review.scoreCards) &&
    review.scoreCards.length &&
    Array.isArray(review.correctList)
  ) {
    return {
      scoreCards: review.scoreCards,
      questionSegments: Array.isArray(review.questionSegments) ? review.questionSegments : [],
      correctList: review.correctList,
      userList: Array.isArray(review.userList) ? review.userList : [],
      audioUrl: review.audioUrl || '',
    };
  }
  return undefined;
}
