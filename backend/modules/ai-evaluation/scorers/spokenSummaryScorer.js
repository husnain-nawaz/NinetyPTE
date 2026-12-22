import { checkResponseForm, getScoreTraits, getScoringRule } from '../../../shared/scoring/index.js';

export const SPOKEN_SUMMARY_ORIGINALITY = ['summary', 'mostly_copied', 'template_dominated'];

const COPY_FEEDBACK = 'Too much of your response repeats the recording word for word. Combine the main ideas into a shorter summary using your own phrasing.';
const TEMPLATE_FEEDBACK = 'Generic template wording takes up too much of your response. Replace it with specific ideas and relationships from the recording.';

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
  const rule = getScoringRule(track, 'listening', 'summarize-spoken-text');
  const form = checkResponseForm(text, rule.form);
  const reason = form.score === 0 ? 'invalid_form' : isMostlyVerbatim(referenceTranscript, text) ? 'mostly_copied' : null;
  return {
    reason,
    form,
    modelTraits: getScoreTraits(rule).filter(({ key }) => key !== 'form'),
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
