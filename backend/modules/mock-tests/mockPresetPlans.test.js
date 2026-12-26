import assert from 'node:assert/strict';
import test from 'node:test';
import { getMockPlanTiming, getMockPresetPlans } from '../../shared/mockPresetPlans.js';
import { matchesMockCatalogKind } from '../../shared/mockCatalogKinds.js';
import { getMockTestPlan } from '../../shared/mockTestPlans.js';
import {
  advanceMockTiming, expireMockTiming, getMockTiming, isFullMockQuestionCount, mockTimingDeadlines,
} from '../../shared/mockTestTiming.js';

test('both tracks have ten distinct full lengths and a preset for every sectional skill and mode', () => {
  const ids = new Set();
  for (const track of ['core', 'academic']) {
    const presets = getMockPresetPlans(track);
    const full = presets.filter(({ mode }) => mode === 'full');
    assert.equal(full.length, 10);
    assert.equal(new Set(full.map(({ questionCount }) => questionCount)).size, 10);
    assert.equal(full[0].questionCount, 60);
    assert.equal(full.at(-1).questionCount, 80);
    assert(full.every(({ durationMinutes }, index) => index === 0 || durationMinutes > full[index - 1].durationMinutes));
    const shortTime = getMockPlanTiming(track, 'full', full[0].plan);
    const longTime = getMockPlanTiming(track, 'full', full.at(-1).plan);
    assert(longTime.parts.find(({ id }) => id === 'reading').minutes > shortTime.parts.find(({ id }) => id === 'reading').minutes);
    for (const mode of ['sectional', 'timed_sectional']) {
      assert.equal(new Set(presets.filter((preset) => preset.mode === mode).map(({ skillSection }) => skillSection)).size, 4);
    }
    for (const preset of presets) {
      assert(!ids.has(preset.blueprintCode));
      ids.add(preset.blueprintCode);
      const base = getMockTestPlan(track, preset.mode, preset.skillSection);
      const tasks = (plan) => plan.sections.flatMap(({ tasks: sectionTasks }) => sectionTasks);
      assert.deepEqual(tasks(preset.plan).map(({ taskSlug }) => taskSlug), tasks(base).map(({ taskSlug }) => taskSlug));
      assert(tasks(preset.plan).every(({ count }) => count > 0));
      assert.equal(tasks(preset.plan).reduce((sum, { count }) => sum + count, 0), preset.questionCount);
    }
  }
});

test('only 60 through 80 are valid Full totals and task budgets follow the actual mix', () => {
  assert([60, 61, 80].every(isFullMockQuestionCount));
  assert([59, 80.5, 81, '60'].every((count) => !isFullMockQuestionCount(count)));
  const essay = [{ skill: 'writing', taskSlug: 'write-essay' }];
  const reading = [{ skill: 'reading', taskSlug: 'reorder-paragraphs' }];
  assert.equal(getMockTiming('academic', 'full', essay).durationMinutes, 20);
  assert.equal(getMockTiming('academic', 'full', reading).durationMinutes, 2);
  const summary = [{ skill: 'listening', taskSlug: 'summarize-spoken-text' }];
  assert.deepEqual(getMockTiming('core', 'timed_sectional', summary).itemSeconds, [480]);
  assert.deepEqual(getMockTiming('academic', 'timed_sectional', summary).itemSeconds, [600]);
});

test('parts have independent clocks and timed tasks advance inside the same part', () => {
  const timing = getMockTiming('academic', 'full', [
    { skill: 'writing', taskSlug: 'summarize-written-text' },
    { skill: 'writing', taskSlug: 'write-essay' },
    { skill: 'reading', taskSlug: 'reorder-paragraphs' },
    { skill: 'reading', taskSlug: 'multiple-choice-single' },
    { skill: 'listening', taskSlug: 'write-from-dictation' },
  ]);
  const minute = 60_000;
  const start = advanceMockTiming(timing, {}, 0, 0);
  const essay = expireMockTiming(timing, start, 10 * minute).state;
  assert.equal(essay.ordinal, 1);
  assert.equal(essay.partStartedAt, 0);
  assert.equal(mockTimingDeadlines(timing, essay).partDeadline, 30 * minute);
  const reading = advanceMockTiming(timing, essay, 2, 22 * minute);
  const nextReading = advanceMockTiming(timing, reading, 3, 23 * minute);
  assert.equal(mockTimingDeadlines(timing, reading).deadline, 26 * minute);
  assert.equal(mockTimingDeadlines(timing, nextReading).deadline, 26 * minute);
  const listening = expireMockTiming(timing, reading, 26 * minute).state;
  assert.equal(listening.ordinal, 4);
  assert.equal(listening.partStartedAt, 26 * minute);
  assert.equal(expireMockTiming(timing, reading, 90 * minute).completedAt, 27 * minute);
});

test('Prediction MT and Preset MT filters can show either or both categories', () => {
  assert(matchesMockCatalogKind('prediction', { prediction: true, preset: false }));
  assert(!matchesMockCatalogKind('preset', { prediction: true, preset: false }));
  assert(matchesMockCatalogKind('preset', { prediction: false, preset: true }));
  assert(!matchesMockCatalogKind('prediction', { prediction: false, preset: true }));
  assert(matchesMockCatalogKind('preset', { prediction: true, preset: true }));
  assert(matchesMockCatalogKind('prediction', { prediction: true, preset: true }));
});
