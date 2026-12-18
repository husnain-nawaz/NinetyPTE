export function getWrittenSummaryTraits(track) {
  const isCore = track === 'core';
  return [
    { key: 'content', label: 'Content', max: isCore ? 2 : 4 },
    { key: 'form', label: 'Form', max: isCore ? 2 : 1 },
    { key: 'grammar', label: 'Grammar', max: 2 },
    { key: 'vocabulary', label: 'Vocabulary', max: 2 },
  ];
}

// The simulated score checks visible formatting. AI practice also assesses sentence completeness.
export function checkWrittenSummaryForm(responseText, track) {
  const text = responseText.trim();
  const wordCount = text ? text.split(/\s+/u).length : 0;

  if (track === 'core') {
    const allCaps = text === text.toUpperCase() && text !== text.toLowerCase();
    const bulletList = text.split(/\r?\n/u).filter(line => line.trim()).every(
      line => /^\s*(?:[-*•]|\d+[.)])\s/u.test(line),
    );
    if (wordCount < 5 || wordCount > 60 || allCaps || bulletList || !/[.,!?;:]/u.test(text)) {
      return { score: 0, feedback: 'Write 25–50 words in one or more complete sentences with standard capitalization and punctuation.' };
    }
    if (wordCount < 25 || wordCount > 50) {
      return { score: 1, feedback: 'Aim for 25–50 words to earn full Form credit.' };
    }
    return { score: 2, feedback: 'Your summary meets the 25–50 word target.' };
  }

  const prose = text.replace(/\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|e\.g|i\.e)\.(?=\s)/giu, abbreviation => abbreviation.replaceAll('.', ''));
  const sentences = new Intl.Segmenter('en', { granularity: 'sentence' }).segment(prose);
  if (wordCount < 5 || wordCount > 75 || !/\.[”’"')\]]*$/u.test(text) || [...sentences].length !== 1) {
    return { score: 0, feedback: 'Write one complete sentence of 5–75 words and end it with a full stop.' };
  }
  return { score: 1, feedback: 'Your summary meets the one-sentence format and the 5–75 word limit.' };
}
