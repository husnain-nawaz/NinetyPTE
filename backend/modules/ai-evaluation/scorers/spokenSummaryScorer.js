export const SPOKEN_SUMMARY_ORIGINALITY = ['summary', 'mostly_copied', 'template_dominated'];

const COPY_FEEDBACK = 'Too much of your response repeats the recording word for word. Combine the main ideas into a shorter summary using your own phrasing.';
const TEMPLATE_FEEDBACK = 'Generic template wording takes up too much of your response. Replace it with specific ideas and relationships from the recording.';

function getForm(text, track) {
  const wordCount = text ? text.split(/\s+/).length : 0;
  const [minimum, fullMin, fullMax, maximum] = track === 'core' ? [5, 20, 30, 40] : [40, 50, 70, 100];
  const target = `Aim for ${fullMin}–${fullMax} words.`;
  if (wordCount < minimum || wordCount > maximum) {
    return { score: 0, feedback: `You wrote ${wordCount} words. A response needs ${minimum}–${maximum} words to earn credit. ${target}` };
  }
  const allCaps = text === text.toUpperCase() && text !== text.toLowerCase();
  const onlyList = text.split(/\r?\n/).filter(line => line.trim()).every(line => /^\s*(?:[-*•▪]|\d+[.)])\s+/.test(line));
  if (allCaps || onlyList || !/[.!?]/.test(text)) {
    return { score: 0, feedback: 'Write a punctuated summary in sentences with standard capitalization.' };
  }
  const score = wordCount >= fullMin && wordCount <= fullMax ? 2 : 1;
  return { score, feedback: score === 2 ? `Your summary meets the ${fullMin}–${fullMax} word target.` : `You wrote ${wordCount} words. ${target}` };
}

function tokenize(text) {
  return text.normalize('NFKC').toLowerCase().replaceAll('’', "'").match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) || [];
}

function isMostlyVerbatim(transcript, summary) {
  const span = 8;
  const summaryWords = tokenize(summary);
  if (summaryWords.length < 16) return false;

  const referenceWords = tokenize(transcript);
  const referenceSpans = new Set();
  for (let i = 0; i <= referenceWords.length - span; i += 1) {
    referenceSpans.add(referenceWords.slice(i, i + span).join(' '));
  }

  // Count distinct response words in long matching spans to avoid counting overlap twice.
  const matched = new Uint8Array(summaryWords.length);
  for (let i = 0; i <= summaryWords.length - span; i += 1) {
    if (referenceSpans.has(summaryWords.slice(i, i + span).join(' '))) {
      matched.fill(1, i, i + span);
    }
  }
  return matched.reduce((sum, value) => sum + value, 0) >= 0.8 * summaryWords.length;
}

export function prepareSpokenSummary({ track, referenceTranscript, responseText }) {
  const text = responseText.trim();
  const form = getForm(text, track);
  const reason = form.score === 0 ? 'invalid_form' : isMostlyVerbatim(referenceTranscript, text) ? 'mostly_copied' : null;
  return {
    reason,
    form,
    modelTraits: [
      { key: 'content', label: 'Content', max: track === 'core' ? 2 : 4 },
      { key: 'grammar', label: 'Grammar', max: 2 },
      { key: 'vocabulary', label: 'Vocabulary', max: 2 },
      { key: 'spelling', label: 'Spelling', max: 2 },
    ],
  };
}

export function buildSpokenSummaryScore({ form, modelTraits, reason }, result) {
  const originality = result?.originality ?? (reason === 'mostly_copied' ? reason : null);
  const reject = Boolean(reason) || originality === 'mostly_copied' || (result?.traits.content.score ?? 0) === 0;
  const templateDominated = originality === 'template_dominated';
  const feedbackSummary = reason === 'invalid_form' ? form.feedback
    : originality === 'mostly_copied' ? COPY_FEEDBACK
    : templateDominated ? TEMPLATE_FEEDBACK
    : result.feedbackSummary.trim().slice(0, 500);

  const [content, grammar, vocabulary, spelling] = modelTraits.map(({ key, label, max }) => {
    const trait = result?.traits[key];
    const allowedMax = templateDominated ? 1 : max;
    const score = reject ? 0 : Math.min(trait.score, allowedMax);
    const feedback = reject ? '' : key === 'content' && templateDominated ? TEMPLATE_FEEDBACK : trait.feedback.trim().slice(0, 500);
    return { label, max, score, feedback };
  });
  const traits = [content, { label: 'Form', max: 2, score: reject ? 0 : form.score, feedback: reject ? '' : form.feedback }, grammar, vocabulary, spelling];
  const total = traits.reduce((sum, trait) => sum + trait.score, 0);
  const maxTotal = traits.reduce((sum, trait) => sum + trait.max, 0);
  const normalize = ({ score, max }) => Math.round(90 * score / max);

  return {
    overallScore: normalize({ score: total, max: maxTotal }),
    contentScore: normalize(content),
    grammarScore: normalize(grammar),
    vocabularyScore: normalize(vocabulary),
    spellingScore: normalize(spelling),
    pronunciationScore: null,
    fluencyScore: null,
    feedbackSummary,
    breakdown: {
      provider: result ? 'gemini' : 'deterministic',
      spokenSummary: { traits, originality },
      ...(reason && { reason }),
    },
  };
}
