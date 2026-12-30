import assert from 'node:assert/strict';
import test from 'node:test';
import { getScoringRule } from '../../shared/scoring/index.js';
import { buildCommunityScore } from './aiEvaluation.model.js';
import { evaluateObjectiveAttempt } from './scorers/deterministicScorer.js';

const author = { id: 7, name: 'Student' };

test('batched recording lookups require a matching owner and the current privacy setting', () => {
  const recordingUrl = '/api/media/voice/voice_7_0123456789abcdef0123';
  const row = { id: 12, userId: author.id, recordingUrl, breakdown: '{}' };
  const rule = getScoringRule('academic', 'speaking', 'read-aloud');
  const view = (ownerId, audioPrivacy = false) => buildCommunityScore(row, { ...author, audioPrivacy }, {
    track: 'academic', skill: 'speaking', taskSlug: 'read-aloud', viewerId: 8, rule,
    voiceOwners: new Map(ownerId ? [[recordingUrl, ownerId]] : []),
  });
  assert.equal(view(author.id).recordingUrl, recordingUrl);
  assert.equal(view(author.id, true).recordingUrl, undefined);
  assert.equal(view(9).recordingUrl, undefined);
  assert.equal(view(null).recordingUrl, undefined);
});

function viewAttempt(track, skill, taskSlug, attempt, audioPrivacy, viewerId = 8) {
  const row = { id: 12, userId: author.id, ...attempt, breakdown: JSON.stringify(attempt.breakdown) };
  return buildCommunityScore(row, { ...author, audioPrivacy }, {
    track, skill, taskSlug, viewerId, rule: getScoringRule(track, skill, taskSlug),
  });
}

test('an existing dictation attempt follows Off → On → Off without a separate share action', async () => {
  const taskSlug = 'write-from-dictation';
  const transcriptText = 'This is interesting in parliament.';
  const responseText = 'This is interesting in government.';
  const attempt = evaluateObjectiveAttempt({ taskSlug, transcriptText, response: { responseText, durationSeconds: 15 } });
  const view = (privacy, viewerId) => viewAttempt('academic', 'listening', taskSlug, attempt, privacy, viewerId);

  const visible = await view(false);
  assert.equal(visible.communityResponsePrivate, false);
  assert.equal(visible.breakdown.dictationReview.userResponseText, responseText);
  assert.match(visible.breakdown.dictationReview.suggestions, /government/);
  const hidden = await view(true);
  assert.equal(hidden.communityResponsePrivate, true);
  assert.equal(hidden.breakdown.dictationReview, undefined);
  assert.equal(hidden.feedbackSummary, undefined);
  assert.doesNotMatch(JSON.stringify(hidden), /government/);
  assert.equal(hidden.communityAnswerKey.correctSentence, transcriptText);
  assert.deepEqual(hidden.communityScoreCards, visible.communityScoreCards);
  assert.equal(hidden.breakdown.durationSeconds, 15);
  assert.equal((await view(true, author.id)).breakdown.dictationReview.userResponseText, responseText);
  assert.deepEqual(await view(false), visible);
  assert.deepEqual(await view(null), visible);
});

test('each practice response format uses the same account privacy on both tracks', async () => {
  const blanks = { passage: 'A ____', responses: [{ answer: 'word', selected: 'submitted' }] };
  const formats = [
    ['speaking', 'read-aloud', { detectedTranscript: 'submitted' }],
    ['writing', 'summarize-written-text', { writing: { responseText: 'submitted' } }],
    ['listening', 'summarize-spoken-text', { writing: { responseText: 'submitted' } }],
    ['reading', 'reading-writing-fill-in-the-blanks', { dropdownReview: blanks }],
    ['reading', 'fill-in-the-blanks', { dragDropReview: blanks }],
    ['listening', 'fill-in-the-blanks', { typedBlanksReview: blanks }],
    ['reading', 'multiple-choice-multiple', { mcqReview: { selectedIds: ['submitted'], correctIds: ['A'] } }],
    ['listening', 'select-missing-word', { mcqReview: { selectedIds: ['submitted'], correctIds: ['B'] } }],
    ['reading', 'reorder-paragraphs', { reorderReview: { userOrder: ['submitted'], score: 0, max: 2 } }],
    ['listening', 'highlight-incorrect-words', { hiwReview: {
      userList: [{ word: 'submitted' }], correctList: ['word'], scoreCards: [{ label: 'Listening', score: 0, max: 1 }],
    } }],
  ];
  for (const track of ['academic', 'core']) {
    for (const [skill, taskSlug, breakdown] of formats) {
      const attempt = { breakdown: { ...breakdown, rubricTraits: [{ feedback: 'individual feedback' }] }, feedbackSummary: 'individual feedback' };
      const visible = await viewAttempt(track, skill, taskSlug, attempt, false);
      assert.match(JSON.stringify(visible.breakdown), /submitted/, taskSlug);
      assert.equal(visible.feedbackSummary, attempt.feedbackSummary);
      const hidden = await viewAttempt(track, skill, taskSlug, attempt, true);
      assert.equal(hidden.communityResponsePrivate, true);
      assert.doesNotMatch(JSON.stringify(hidden), /submitted|individual feedback/, taskSlug);
    }
  }
});
