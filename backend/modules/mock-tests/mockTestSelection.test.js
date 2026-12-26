import assert from 'node:assert/strict';
import test from 'node:test';
import { getPracticeSkillGroupsForTrack } from '../../shared/practiceTasksMeta.js';
import { getMockTestPlan, hasMockDifficultyMix, MOCK_DIFFICULTY_MIXES } from '../../shared/mockTestPlans.js';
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

test('a narrow pool can use another level while keeping the requested overall mix', () => {
  const plan = getMockTestPlan('core', 'full');
  const pool = makePool(plan).filter(({ taskSlug, difficulty }) => taskSlug !== 'write-email' || difficulty === 'hard');
  const { questions } = selectMockQuestions(plan, pool, 'easy');
  assert.ok(hasMockDifficultyMix(countMockDifficulties(questions), 'easy'));
  assert.equal(questions.filter(({ taskSlug, difficulty }) => taskSlug === 'write-email' && difficulty === 'hard').length, 2);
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
