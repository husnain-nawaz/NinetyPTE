import assert from 'node:assert/strict';
import test from 'node:test';
import { isCustomMockId } from '../../shared/customMockId.js';
import { getMockTestPlan, MOCK_SKILL_CODES } from '../../shared/mockTestPlans.js';
import { getScoringRule } from '../../shared/scoring/index.js';
import { hasPublishedMockAnswer, MOCK_SPEAKING_TIMING } from '../../shared/mockAnswerRules.js';
import { buildManagedMockReport, publicMockQuestion, staffMockQuestionPreview } from './mockExamContent.js';
import { lockPublishedMockVersion } from './mockTestDrafts.model.js';

const taskKeys = (plan) => plan.sections.flatMap(({ skill, tasks }) => tasks.map(({ taskSlug }) => `${skill}/${taskSlug}`));

test('mock start locks the active catalog version with MariaDB-compatible SQL', async () => {
  const code = 'apex-mock-9b155f40-4974-4f8a-aefe-074de6ae6f4c';
  const manager = {
    async query(sql, params) {
      assert.match(sql, /LOCK IN SHARE MODE\s*$/i);
      assert.match(sql, /archived_at IS NULL AND is_active = 1/i);
      assert.deepEqual(params, [code, 'apex-mock-%']);
      return [{ version: 'current' }];
    },
  };
  await lockPublishedMockVersion(manager, code, 'current');
  await assert.rejects(lockPublishedMockVersion(manager, code, 'stale'), { statusCode: 409 });
  await assert.rejects(lockPublishedMockVersion({ query: async () => [] }, code, 'current'), { statusCode: 409 });
});

test('custom voucher unlock accepts current and legacy mock IDs on the selected track', () => {
  const uuid = '9b155f40-4974-4f8a-aefe-074de6ae6f4c';
  assert(isCustomMockId(`academic-custom-${uuid}`, 'academic'));
  assert(isCustomMockId('core-custom-1798600000000', 'core'));
  assert(!isCustomMockId(`academic-custom-${uuid}`, 'core'));
  assert(!isCustomMockId(`apex-mock-${uuid}`, 'academic'));
  assert(!isCustomMockId('academic-custom-unknown', 'academic'));
  assert(!isCustomMockId('', undefined));
});

test('sectional plans include every contributing task, and timed plans stay in the selected module', () => {
  for (const track of ['core', 'academic']) {
    const full = taskKeys(getMockTestPlan(track, 'full'));
    for (const [skill, score] of Object.entries(MOCK_SKILL_CODES)) {
      const sectional = getMockTestPlan(track, 'sectional', skill);
      const timed = getMockTestPlan(track, 'timed_sectional', skill);
      assert.deepEqual(taskKeys(sectional), full.filter((key) => getScoringRule(track, ...key.split('/')).skills.includes(score)));
      assert.deepEqual(taskKeys(timed), full.filter((key) => key.startsWith(`${skill}/`)));
      assert.equal(sectional.sections.reduce((sum, section) => sum + section.questionCount, 0), sectional.questionCount);
    }
  }
  assert.ok(taskKeys(getMockTestPlan('core', 'sectional', 'reading')).includes('speaking/read-aloud'));
  assert.ok(!taskKeys(getMockTestPlan('academic', 'sectional', 'reading')).includes('speaking/read-aloud'));
});

test('public questions are deterministic and hide correct answers and audio transcripts', () => {
  const listening = {
    skill: 'listening', taskSlug: 'multiple-choice-single', audioUrl: '/recording',
    promptText: 'Which statement is correct?', transcriptText: 'Private script',
    modelAnswer: { mcqOptions: [{ id: 'A', label: 'Choice A', correct: true }, { id: 'B', label: 'Choice B', correct: false }] },
  };
  const publicItem = publicMockQuestion(listening, 1);
  assert.deepEqual(publicItem.options, [{ id: 'A', label: 'Choice A' }, { id: 'B', label: 'Choice B' }]);
  assert.equal(publicItem.passage, '');
  assert.ok(!JSON.stringify(publicItem).includes('Private script'));

  const question = {
    skill: 'reading', taskSlug: 'reading-writing-fill-in-the-blanks', promptText: 'The [[1]] is visible.',
    modelAnswer: { dropdownBlanks: [{ id: '1', answer: 'river', options: ['river', 'mountain'] }] },
  };
  assert.deepEqual(publicMockQuestion(question, 0).dropdown, [{ id: '1', options: ['river', 'mountain'] }]);
  const reorder = {
    skill: 'reading', taskSlug: 'reorder-paragraphs',
    modelAnswer: { reorderParagraphs: [{ id: 'A', text: 'First', correctOrder: 1 }, { id: 'B', text: 'Second', correctOrder: 2 }] },
  };
  assert.deepEqual(publicMockQuestion(reorder, 0).paragraphs, [{ id: 'B', text: 'Second' }, { id: 'A', text: 'First' }]);
});

test('mock progression requires a response that belongs to the current task', () => {
  const cases = [
    [{ skill: 'speaking' }, { audioBase64: 'voice' }, { responseText: 'text instead' }],
    [{ skill: 'speaking' }, { recordingUrl: '/api/media/voice/response' }, { audioBase64: '   ' }],
    [{ skill: 'writing' }, { responseText: 'A short response.' }, { responseText: '\n \t ' }],
    [{ skill: 'listening', taskSlug: 'write-from-dictation' }, { responseText: 'The' }, { selectedChoices: ['x'] }],
    [{ options: [{ id: 'a' }, { id: 'b' }] }, { selectedChoices: ['b'] }, { selectedChoices: ['missing'] }],
    [{ paragraphs: [{ id: 'p1' }, { id: 'p2' }] }, { reorderTargetIds: ['p2'] }, { reorderSourceIds: ['p1', 'p2'] }],
    [{ tokens: ['first', 'word'] }, { highlightedWords: [0] }, { highlightedWords: [2] }],
    [{ dropdown: [{ id: '4', options: ['a', 'b'] }] }, { dropdownSelections: { 4: 'b' } }, { dropdownSelections: { 4: ' ' } }],
    [{ choices: ['a', 'b'], passage: 'One [[5]] and [[7]].' }, { blankSelections: { 1: 'a' } }, { blankSelections: { 5: 'a' } }],
    [{ editorMode: 'blanks-typed', passage: 'One [[2]].' }, { blankSelections: { 0: 'a' } }, { blankSelections: { 0: ' ' } }],
  ];
  for (const [question, partial, invalid] of cases) {
    assert.equal(hasPublishedMockAnswer(question, partial), true);
    assert.equal(hasPublishedMockAnswer(question, invalid), false);
    assert.equal(hasPublishedMockAnswer(question, {}), false);
  }
  assert.equal(MOCK_SPEAKING_TIMING['read-aloud'][0], 35);
});

test('staff audio previews expose the spoken question and preserve rich transcripts', () => {
  const question = {
    skill: 'speaking', taskSlug: 'answer-short-question', audioUrl: '/recording',
    promptText: 'What instrument measures temperature?',
    modelAnswer: { acceptedAnswers: ['Thermometer'] },
  };
  assert.equal(staffMockQuestionPreview(question, 0).audioScript.text, question.promptText);
  assert.equal(staffMockQuestionPreview({ ...question, promptText: '' }, 0).audioScript, null);
  assert.ok(!Object.hasOwn(staffMockQuestionPreview({ ...question, audioUrl: null }, 0), 'audioScript'));
  assert.ok(!Object.hasOwn(publicMockQuestion(question, 0), 'audioScript'));

  const text = 'The exhibition opened on Monday.';
  const document = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text, marks: [{ type: 'bold' }] }] }] };
  const listening = {
    skill: 'listening', taskSlug: 'multiple-choice-single', audioUrl: '/recording',
    promptText: 'When did the exhibition open?', modelAnswer: { stem: 'When did the exhibition open?' },
  };
  assert.equal(staffMockQuestionPreview(listening, 0).audioScript, null);
  const rich = { ...listening, transcriptText: text, modelAnswer: { ...listening.modelAnswer, transcriptDocument: document } };
  assert.deepEqual(staffMockQuestionPreview(rich, 0).audioScript, { text, document });
  assert.ok(!JSON.stringify(publicMockQuestion(rich, 0)).includes(text));
});

test('staff audio previews use saved dictation and complete listening passages', () => {
  const listening = { skill: 'listening', audioUrl: '/recording' };
  const dictation = { ...listening, taskSlug: 'write-from-dictation', modelAnswer: { referenceSentence: 'The train arrives at noon.' } };
  assert.equal(staffMockQuestionPreview(dictation, 0).audioScript.text, 'The train arrives at noon.');

  const blanks = { ...listening, taskSlug: 'fill-in-the-blanks', promptText: 'The [[1]] is visible.', modelAnswer: { answers: ['river'] } };
  assert.equal(staffMockQuestionPreview(blanks, 0).audioScript.text, 'The river is visible.');
  assert.equal(staffMockQuestionPreview({ ...blanks, modelAnswer: { answers: [] } }, 0).audioScript, null);

  const highlight = { ...listening, taskSlug: 'highlight-incorrect-words', promptText: 'The road is closed.' };
  const modelAnswer = { highlightIncorrectWords: { targets: [{ index: 1, right: 'bridge' }] } };
  assert.equal(staffMockQuestionPreview({ ...highlight, modelAnswer }, 0).audioScript.text, 'The bridge is closed.');
  assert.equal(staffMockQuestionPreview(highlight, 0).audioScript, null);
});

test('the Reading score includes cross-module scores and counts unattempted questions without inventing pending scores', () => {
  const exam = {
    blueprintCode: 'fixture', track: 'core', mode: 'sectional', skillSection: 'reading',
    questions: [
      { id: 1, skill: 'speaking', taskSlug: 'read-aloud' },
      { id: 2, skill: 'writing', taskSlug: 'summarize-written-text' },
      { id: 3, skill: 'listening', taskSlug: 'highlight-incorrect-words' },
      { id: 4, skill: 'reading', taskSlug: 'multiple-choice-single' },
    ],
  };
  const report = buildManagedMockReport({ id: 4, elapsed_seconds: 98 }, exam, [
    { ordinal: 0, result: { overallScore: 60 }, recordingUrl: '/api/media/voice/voice_1_abcd', recordingDurationSeconds: 8 },
    { ordinal: 1, result: { overallScore: 50, readingScore: 80 } },
    { ordinal: 2, result: null },
  ]);
  assert.equal(report.reading, 47);
  assert.equal(report.writing, null);
  assert.deepEqual(report.pending, [2]);
  assert.equal(report.questionResults[0].audioUrl, '/api/media/voice/voice_1_abcd');
  assert.equal(report.questionResults[0].audioDurationSeconds, 8);
  assert.equal(report.questionResults[1].audioUrl, undefined);
  assert.deepEqual(report.questionResults[2].skillPills, []);
});
