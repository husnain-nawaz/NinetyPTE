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

test('Home practice filters count completion in the selected period and keep calendar dates independent', () => {
  const oldQuestion = question('reading', 'multiple-choice-single', 'older');
  const oldAttempt = { ...oldQuestion, createdAt: '2026-12-10T09:00:00Z', score: 50 };
  const baseline = { track: 'academic', questions: [read, listen, oldQuestion], attempts: [...attempts, oldAttempt], nowMs, offsetMs, includeDailyPractice: true };
  const short = summarizePractice({ ...baseline, homeTimeframe: 'Last 15 days' });
  const long = summarizePractice({ ...baseline, homeTimeframe: 'Last 30 days' });
  assert.equal(short.practiceByTask['reading:multiple-choice-single'].done, 1);
  assert.equal(long.practiceByTask['reading:multiple-choice-single'].done, 2);
  assert.equal(short.topSummaryCounts.reading.count, long.topSummaryCounts.reading.count);
  assert.deepEqual(short.practiceByDate['2026-12-10'], { 'reading:multiple-choice-single': 1 });
  assert.deepEqual(short.practiceByDate, long.practiceByDate);
});

test('practice totals and attempts stay separate when Reading and Listening share a task slug', () => {
  const readingFill = question('reading', 'fill-in-the-blanks', 'R2', true);
  const listeningFill = question('listening', 'fill-in-the-blanks', 'L2');
  const result = summarizePractice({
    track: 'academic', questions: [read, listen, readingFill, listeningFill],
    attempts: [...attempts, { ...readingFill, createdAt: '2026-12-27T01:30:00Z' }],
    nowMs, offsetMs,
  });
  assert.deepEqual(result.practiceByTask['reading:multiple-choice-single'], { total: 1, done: 1, today: 2 });
  assert.deepEqual(result.practiceByTask['listening:multiple-choice-single'], { total: 1, done: 1, today: 1 });
  assert.deepEqual(result.practiceByTask['reading:fill-in-the-blanks'], { total: 1, done: 1, today: 1 });
  assert.deepEqual(result.practiceByTask['listening:fill-in-the-blanks'], { total: 1, done: 0, today: 0 });
});

test('a linked question counts in each eligible bank and other-track tasks stay out of progress', () => {
  const linked = question('speaking', 'read-aloud', 'RA1', true);
  const essay = question('writing', 'write-essay', 'E1');
  const email = question('writing', 'write-email', 'EM1', true);
  const academic = summarizePractice({
    track: 'academic', questions: [linked, essay, email],
    attempts: [{ ...email, createdAt: '2026-12-27T01:30:00Z' }], nowMs, offsetMs,
  });
  const core = summarizePractice({
    track: 'core', questions: [linked, essay, email],
    attempts: [{ ...email, createdAt: '2026-12-27T01:30:00Z' }], nowMs, offsetMs,
  });
  assert.equal(academic.topSummaryCounts.speaking.count, 1);
  assert.equal(core.topSummaryCounts.speaking.count, 1);
  assert.equal(academic.topSummaryCounts.predictions.count, 1);
  assert.equal(core.topSummaryCounts.predictions.count, 2);
  assert.equal(academic.todayTotalCount, 0);
  assert.equal(academic.todayAverageScore, null);
  assert.equal(academic.todaysSkills.speaking.avgScore, null);
  assert.equal(core.todayTotalCount, 1);
  assert(!Object.hasOwn(academic.practiceByTask, 'writing:write-email'));
  assert(!Object.hasOwn(core.practiceByTask, 'writing:write-essay'));
});

test('performance task codes distinguish track-specific tasks for the selected chart', () => {
  assert(performanceChartTasks('core').some(({ code }) => code === 'PC:WEM'));
  assert(!performanceChartTasks('academic').some(({ code }) => code === 'PC:WEM'));
  assert.equal(performanceTaskCode('listening', 'summarize-spoken-text', 'academic'), 'SST');
  assert.equal(performanceTaskCode('listening', 'summarize-spoken-text', 'core'), 'PC:SST');
});

test('mock progress counts unique published tests and keeps modes independent', () => {
  const catalog = [{ mode: 'full', blueprintCode: 'A' }, { mode: 'sectional', blueprintCode: 'B' }, { mode: 'timed_sectional', blueprintCode: 'C' }];
  assert.deepEqual(summarizeMockCatalog(catalog, [{ blueprintCode: 'A' }, { blueprintCode: 'A' }, { blueprintCode: 'old' }]), {
    full: { done: 1, total: 1 }, sectional: { done: 0, total: 1 }, timed_sectional: { done: 0, total: 1 },
  });
});
