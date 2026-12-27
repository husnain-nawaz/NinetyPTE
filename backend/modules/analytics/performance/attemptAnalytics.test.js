import assert from 'node:assert/strict';
import test from 'node:test';
import { performanceChartTasks, performanceTaskCode } from '../../../shared/performanceTasks.js';
import { summarizeMockCatalog, summarizePractice } from './attemptAnalytics.js';

const nowMs = Date.parse('2026-12-27T02:00:00Z');
const offsetMs = 5 * 3_600_000;
const question = (skill, taskSlug, questionCode, isPrediction = false) => ({ skill, taskSlug, questionCode, isPrediction });
const read = question('reading', 'multiple-choice-single', 'R1', true);
const listen = question('listening', 'multiple-choice-single', 'L1');
const attempts = [
  { ...read, createdAt: '2026-12-26T20:00:00Z', score: 0, seconds: 30 },
  { ...read, createdAt: '2026-12-27T00:00:00Z', score: 80, seconds: 90 },
  { ...listen, createdAt: '2026-12-27T01:00:00Z', score: 60, seconds: 50 },
  { ...read, createdAt: '2026-12-26T18:00:00Z', score: 24, seconds: 20 },
];

test('personal analytics apply local day boundaries and count repeat attempts without inflating question completion', () => {
  const result = summarizePractice({ track: 'academic', questions: [read, listen], attempts, timeframe: 'Last 1 day', nowMs, offsetMs });
  assert.equal(result.todayKey, '2026-12-27');
  assert.equal(result.todayTotalCount, 3);
  assert.deepEqual(result.analytics.timeline.seriesBySkill.Reading, [0, 80, null, null, null, null]);
  assert.equal(result.analytics.scoresByCode['R:MCS'], 40);
  assert.equal(result.analytics.timesByCode['R:MCS'], 120);
  assert.equal(result.analytics.scoresByCode['L:MCS'], 60);
  assert.equal(result.analytics.skillStats.Reading.attempted, 1);
});

test('prediction filters apply to scores, time and the timeline without turning missing skills into zero scores', () => {
  const result = summarizePractice({ track: 'academic', questions: [read, listen], attempts, timeframe: 'Last 1 day',
    questionFilter: 'Prediction', nowMs, offsetMs });
  assert.equal(result.analytics.attemptCount, 2);
  assert.equal(result.analytics.timesByCode['L:MCS'], undefined);
  assert.equal(result.analytics.skillStats.Listening.score, null);
  assert(result.analytics.timeline.seriesBySkill.Listening.every((score) => score === null));
});

test('Core task codes match the personal chart and share a common code for site-wide activity', () => {
  assert(performanceChartTasks('core').some(({ code }) => code === 'PC:WEM'));
  assert(!performanceChartTasks('academic').some(({ code }) => code === 'PC:WEM'));
  assert.equal(performanceTaskCode('writing', 'write-email'), 'WEM');
  assert.equal(performanceTaskCode('listening', 'summarize-spoken-text'), 'SST');
});

test('mock progress counts unique published tests and keeps modes independent', () => {
  const catalog = [{ mode: 'full', blueprintCode: 'A' }, { mode: 'sectional', blueprintCode: 'B' }, { mode: 'timed_sectional', blueprintCode: 'C' }];
  assert.deepEqual(summarizeMockCatalog(catalog, [{ blueprintCode: 'A' }, { blueprintCode: 'A' }, { blueprintCode: 'old' }]), {
    full: { done: 1, total: 1 }, sectional: { done: 0, total: 1 }, timed_sectional: { done: 0, total: 1 },
  });
});
