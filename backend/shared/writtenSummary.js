import { checkResponseForm, getScoreTraits, getScoringRule } from './scoring/index.js';

export function getWrittenSummaryTraits(track) {
  return getScoreTraits(getScoringRule(track, 'writing', 'summarize-written-text'));
}

export function checkWrittenSummaryForm(responseText, track) {
  const rule = getScoringRule(track, 'writing', 'summarize-written-text');
  return checkResponseForm(responseText, rule.form);
}
