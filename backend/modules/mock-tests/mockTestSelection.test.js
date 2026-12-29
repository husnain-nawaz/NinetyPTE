import assert from 'node:assert/strict';
import test from 'node:test';
import { getPracticeSkillGroupsForTrack } from '../../shared/practiceTasksMeta.js';
import {
  getMockTestPlan, hasMockDifficultyMix, isMockDifficultyTarget, MAX_AUTOMATIC_HARD_PERCENT, MOCK_DIFFICULTY_MIXES, MOCK_GENERATION_PRESETS,
} from '../../shared/mockTestPlans.js';
import { countMockDifficulties, organizeMockQuestions, selectMockQuestions } from './mockTestSelection.js';

function makePool(plan, levels = ['easy', 'medium', 'hard']) {
  const pool = [];
  for (const { skill, tasks } of plan.sections) {
    for (const { taskSlug, count } of tasks) {
      for (const difficulty of levels) {
        for (let index = 0; index < count * 2; index += 1) {
          const id = pool.length + 1;
          pool.push({ id, skill, taskSlug, difficulty, title: `Question ${id}`, questionCode: `q-${id}` });
        }
      }
    }
  }
  return pool;
}

for (const [track, expectedCounts] of [
  ['core', [29, 4, 15, 14]],
  ['academic', [34, 3, 16, 17]],
]) {
  test(`${track} full mocks cover every track task in a mixed, duplicate-free set`, () => {
    const plan = getMockTestPlan(track, 'full');
    assert.deepEqual(plan.sections.map(({ questionCount }) => questionCount), expectedCounts);
    assert.equal(plan.durationMinutes, track === 'core' ? 115 : 137);
    for (const { skill, tasks } of getPracticeSkillGroupsForTrack(track)) {
      const section = plan.sections.find((item) => item.skill === skill);
      assert.deepEqual(section.tasks.map(({ taskSlug }) => taskSlug).sort(), tasks.map(({ slug }) => slug).sort());
    }

    const pool = makePool(plan);
    for (const [difficulty, mix] of Object.entries(MOCK_DIFFICULTY_MIXES)) {
      const { questions } = selectMockQuestions(plan, [...pool, ...pool], difficulty);
      assert.equal(questions.length, plan.questionCount);
      assert.equal(new Set(questions.map(({ id }) => id)).size, questions.length);
      const counts = countMockDifficulties(questions);
      assert.ok(hasMockDifficultyMix(counts, difficulty));
      assert(counts.hard * 100 <= questions.length * MAX_AUTOMATIC_HARD_PERCENT);
      for (const [level, target] of Object.entries(mix)) {
        assert.ok(Math.abs(counts[level] - questions.length * target / 100) <= 1);
      }
      const sections = organizeMockQuestions(plan, questions);
      assert.ok(sections.every(({ tasks }) => tasks.every(({ count, questions }) => count === questions.length)));
      assert.throws(() => organizeMockQuestions(plan, [...questions].reverse()), /match the exam plan/);
    }
  });
}

test('reroll uses different questions when sufficient alternatives exist', () => {
  const plan = getMockTestPlan('core', 'full');
  const pool = makePool(plan);
  const first = selectMockQuestions(plan, pool, 'easy', { random: () => 0.42 });
  const avoid = new Set(first.questions.map(({ id }) => id));
  const second = selectMockQuestions(plan, pool, 'easy', { avoid, random: () => 0.42 });
  assert.ok(second.questions.every(({ id }) => !avoid.has(id)));
});

test('the hard cap applies after rounding and rerolls keep a genuinely mixed short test', () => {
  assert.equal(hasMockDifficultyMix({ easy: 15, medium: 21, hard: 24 }, 'hard'), true);
  assert.equal(hasMockDifficultyMix({ easy: 14, medium: 21, hard: 25 }, 'hard'), false);
  assert.equal(hasMockDifficultyMix({ easy: 39, medium: 13, hard: 8 }, 'easy'), false);
  for (const track of ['core', 'academic']) {
    const plan = getMockTestPlan(track, 'timed_sectional', 'writing');
    const pool = makePool(plan);
    const first = selectMockQuestions(plan, pool, 'hard');
    const second = selectMockQuestions(plan, pool, 'hard', { avoid: new Set(first.questions.map(({ id }) => id)) });
    for (const result of [first, second]) {
      assert.equal(result.questions.length, plan.questionCount);
      assert(countMockDifficulties(result.questions).hard * 100 <= plan.questionCount * MAX_AUTOMATIC_HARD_PERCENT);
    }
  }
});

test('a narrow pool can use another level while keeping the requested overall mix', () => {
  const plan = getMockTestPlan('core', 'full');
  const pool = makePool(plan).filter(({ taskSlug, difficulty }) => taskSlug !== 'write-email' || difficulty === 'hard');
  const { questions } = selectMockQuestions(plan, pool, 'easy');
  assert.ok(hasMockDifficultyMix(countMockDifficulties(questions), 'easy'));
  assert.equal(questions.filter(({ taskSlug, difficulty }) => taskSlug === 'write-email' && difficulty === 'hard').length, 2);
});

test('prediction signals influence the task allocation and ranking within the overall difficulty constraints', () => {
  const plan = getMockTestPlan('core', 'full');
  const pool = makePool(plan);
  const signals = new Map(pool.filter(({ difficulty, taskSlug }) =>
    difficulty === 'hard' || taskSlug === 'write-email').map(({ id }) => [id, { weight: 1 }]));
  const stronger = pool.filter(({ difficulty, taskSlug }) => difficulty === 'hard' && taskSlug === 'read-aloud').at(-1);
  signals.set(stronger.id, { weight: 5 });
  const preset = selectMockQuestions(plan, pool, 'easy', { random: () => 0.42 }).questions;
  const prediction = selectMockQuestions(plan, pool, 'easy', { predictionSignals: signals, random: () => 0.42 }).questions;
  const signalCount = (questions) => questions.filter(({ id }) => signals.has(id)).length;
  assert.ok(signalCount(prediction) > signalCount(preset));
  assert.ok(prediction.some(({ id }) => id === stronger.id));
  assert.ok(hasMockDifficultyMix(countMockDifficulties(prediction), 'easy'));
  assert.ok(prediction.every((question, index) => question.taskSlug === preset[index].taskSlug));
});

test('missing tasks and unavailable difficulty mixes are reported separately', () => {
  const plan = getMockTestPlan('core', 'full');
  const pool = makePool(plan);
  const withoutEmail = pool.filter(({ taskSlug }) => taskSlug !== 'write-email');
  assert.deepEqual(selectMockQuestions(plan, withoutEmail, 'hard').shortages, [
    { skill: 'writing', title: 'Write Email', required: 2, available: 0 },
  ]);
  const withoutHard = pool.filter(({ difficulty }) => difficulty !== 'hard');
  const result = selectMockQuestions(plan, withoutHard, 'hard');
  assert.equal(result.questions, undefined);
  assert.deepEqual(result.availableMix, { easy: 124, medium: 124, hard: 0 });
});

test('all four presets and custom targets work on both exam tracks', () => {
  const presets = Object.values(MOCK_GENERATION_PRESETS).map(({ mix }) => mix);
  assert.equal(presets.length, 4);
  assert.equal(new Set(presets.map((mix) => JSON.stringify(mix))).size, 4);
  const custom = { easy: 15, medium: 70, hard: 15 };
  for (const track of ['core', 'academic']) {
    const plan = getMockTestPlan(track, 'full');
    const pool = makePool(plan);
    const predictionSignals = new Map(pool.filter(({ difficulty }) => difficulty === 'hard').map(({ id }) => [id, { weight: 5 }]));
    for (const mix of [...presets, custom]) {
      assert(isMockDifficultyTarget(mix));
      const result = selectMockQuestions(plan, pool, 'medium', { difficultyMix: mix, predictionSignals });
      const counts = countMockDifficulties(result.questions);
      assert.equal(result.questions.length, plan.questionCount);
      assert.equal(result.targetAdjusted, false);
      assert(counts.hard * 100 <= plan.questionCount * MAX_AUTOMATIC_HARD_PERCENT);
      for (const [level, percent] of Object.entries(mix)) assert(Math.abs(counts[level] - plan.questionCount * percent / 100) <= 1);
    }
  }
});

test('custom targets require five-point steps, a total of 100 and the automatic Difficult cap', () => {
  assert(isMockDifficultyTarget({ easy: 0, medium: 100, hard: 0 }));
  for (const mix of [
    { easy: 31, medium: 44, hard: 25 },
    { easy: 25, medium: 35, hard: 45 },
    { easy: 20, medium: 35, hard: 45 },
    { easy: '30', medium: 45, hard: 25 },
    { easy: 30, medium: 45 },
  ]) assert(!isMockDifficultyTarget(mix));
});

test('custom mixes explain bank shortages and keep zero-percent difficulty levels excluded', () => {
  const plan = getMockTestPlan('core', 'full');
  const pool = makePool(plan);
  const adjusted = selectMockQuestions(plan, pool.filter(({ difficulty }) => difficulty !== 'medium'), 'medium', {
    difficultyMix: MOCK_GENERATION_PRESETS.medium.mix,
  });
  assert.equal(adjusted.targetAdjusted, true);
  assert.equal(adjusted.questions.length, plan.questionCount);

  const difficultyMix = { easy: 40, medium: 60, hard: 0 };
  const exact = selectMockQuestions(plan, pool, 'hard', { difficultyMix });
  assert.equal(countMockDifficulties(exact.questions).hard, 0);
  const result = selectMockQuestions(plan, pool.filter(({ taskSlug, difficulty }) => taskSlug !== 'write-email' || difficulty === 'hard'),
    'medium', { difficultyMix });
  assert.equal(result.questions, undefined);
  assert(result.availableMix.hard > 0);
});
