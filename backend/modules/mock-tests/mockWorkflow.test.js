import assert from 'node:assert/strict';
import test from 'node:test';
import { getMockTestPlan, MOCK_SKILL_CODES } from '../../shared/mockTestPlans.js';
import { getScoringRule } from '../../shared/scoring/index.js';
import { buildManagedMockReport, publicMockQuestion } from './mockExamContent.js';

const taskKeys = (plan) => plan.sections.flatMap(({ skill, tasks }) => tasks.map(({ taskSlug }) => `${skill}/${taskSlug}`));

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
    { ordinal: 0, result: { overallScore: 60 } },
    { ordinal: 1, result: { overallScore: 50, readingScore: 80 } },
    { ordinal: 2, result: null },
  ]);
  assert.equal(report.reading, 47);
  assert.equal(report.writing, null);
  assert.deepEqual(report.pending, [2]);
  assert.deepEqual(report.questionResults[2].skillPills, []);
});
