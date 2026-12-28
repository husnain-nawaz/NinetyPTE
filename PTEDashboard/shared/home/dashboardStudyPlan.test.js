import assert from 'node:assert/strict';
import test from 'node:test';
import { ACADEMIC_HOME_DATA } from '../../PTEAcademic/home/homeData.js';
import { CORE_HOME_DATA } from '../../PTECore/home/coreHomeData.js';
import { getPracticeSkillGroupsForTrack } from '../../../backend/shared/practiceTasksMeta.js';
import { buildDashboardStudyPlan } from './dashboardStudyPlan.js';

const today = '2026-12-28';
const base = {
  today, selectedDay: today, track: 'academic', skill: 'Speaking', tasks: ACADEMIC_HOME_DATA.practiceTasks.Speaking,
  preferences: { targetId: 'superior', targetSaved: true, examDate: '2027-01-02' },
  realtime: {
    practiceByTask: {
      'speaking:read-aloud': { total: 20, today: 3 },
      'speaking:repeat-sentence': { total: 7, today: 1 },
      'speaking:describe-image': { total: 1, today: 0 },
      'speaking:retell-lecture': { total: 0, today: 0 },
    },
    practiceByDate: { '2026-12-27': { 'speaking:repeat-sentence': 5 } },
    analytics: { skillStats: { Speaking: { score: 65 } }, scoresByCode: { RA: 75, RS: 55, DI: 68, RL: 30 } },
  },
};

test('each track includes its complete question types in all four calendar sections', () => {
  for (const [track, data] of [['academic', ACADEMIC_HOME_DATA], ['core', CORE_HOME_DATA]]) {
    for (const { label, tasks } of getPracticeSkillGroupsForTrack(track)) {
      const plan = buildDashboardStudyPlan({ ...base, track, skill: label, tasks: data.practiceTasks[label], preferences: undefined });
      assert.deepEqual(plan.rows.map(({ to }) => to.split('/').at(-1)).sort(), tasks.map(({ slug }) => slug).sort());
      assert.ok(plan.rows.every(({ to }) => to.startsWith(track === 'core' ? '/v1/core/practice/' : '/v1/practice/')));
    }
  }
});

test('saved skill targets and the exam countdown affect suggested attempts without changing actual counts', () => {
  const near = buildDashboardStudyPlan(base);
  assert.equal(near.daysUntilExam, 5);
  assert.equal(near.targetScore, 88);
  assert.equal(near.recentAverage, 65);
  assert.equal(near.focus.name, 'Repeat Sentence');
  assert.deepEqual(near.rows.slice(0, 1).map(({ count, goal }) => ({ count, goal })), [{ count: 3, goal: 1 }]);
  assert.equal(near.rows.find(({ name }) => name === 'Repeat Sentence').goal, 3);
  assert.equal(near.rows.find(({ name }) => name === 'Re-Tell Lecture').goal, null);

  const changed = buildDashboardStudyPlan({ ...base, preferences: { targetId: 'competent', targetSaved: true, examDate: '2027-02-01' } });
  assert.equal(changed.targetScore, 54);
  assert.equal(changed.focus, undefined);
  assert.deepEqual(changed.rows.slice(0, 1).map(({ count, goal }) => ({ count, goal })), [{ count: 3, goal: 2 }]);
  assert.equal(changed.rows.find(({ name }) => name === 'Describe Image').goal, 1);
});

test('calendar history uses counts from the selected day, while the exam day suggests light review', () => {
  const previous = buildDashboardStudyPlan({ ...base, selectedDay: '2026-12-27' });
  assert.equal(previous.hasPracticeGoal, false);
  assert.equal(previous.rows.find(({ name }) => name === 'Repeat Sentence').count, 5);
  assert.ok(previous.rows.every(({ goal }) => goal === null));

  const review = buildDashboardStudyPlan({ ...base, selectedDay: '2027-01-02' });
  assert.equal(review.isExamDay, true);
  assert.equal(review.focus, null);
  assert.ok(review.rows.every(({ goal, count }) => count === 0 && (goal === null || goal === 1)));
  assert.equal(buildDashboardStudyPlan({ ...base, selectedDay: '2027-01-03' }).isAfterExam, true);
});

test('missing practice data is not shown as zero and a default target is a suggestion', () => {
  const plan = buildDashboardStudyPlan({ ...base, preferences: undefined, realtime: undefined });
  assert.equal(plan.targetSaved, false);
  assert.equal(plan.daysUntilExam, null);
  assert.equal(plan.recentAverage, null);
  assert.ok(plan.rows.every(({ goal, count }) => goal === null && count === null));
});
