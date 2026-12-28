import assert from 'node:assert/strict';
import test from 'node:test';
import { ACADEMIC_HOME_DATA } from '../../PTEAcademic/home/homeData.js';
import { CORE_HOME_DATA } from '../../PTECore/home/coreHomeData.js';
import { dailyStudyGoals } from '../../../backend/shared/dashboardStudyGoals.js';
import { getPracticeSkillGroupsForTrack } from '../../../backend/shared/practiceTasksMeta.js';
import { buildDashboardStudyPlan, practiceDayStatus } from './dashboardStudyPlan.js';

const today = '2026-12-28';
const base = {
  today, selectedDay: today, track: 'academic', skill: 'Speaking', tasks: ACADEMIC_HOME_DATA.practiceTasks.Speaking,
  preferences: { targetId: 'superior', targetSaved: true, examDate: '2027-01-02' },
  realtime: {
    track: 'academic', todayKey: today,
    practiceByTask: {
      'speaking:read-aloud': { total: 20, today: 3 },
      'speaking:repeat-sentence': { total: 7, today: 1 },
      'speaking:describe-image': { total: 1, today: 0 },
      'speaking:retell-lecture': { total: 0, today: 0 },
    },
    practiceByDate: { '2026-12-27': { 'speaking:repeat-sentence': 5 } },
    studyPlans: {
      [today]: { 'speaking:read-aloud': 2, 'speaking:repeat-sentence': 4, 'speaking:describe-image': 1 },
      '2026-12-27': { 'speaking:read-aloud': 1, 'speaking:repeat-sentence': 3 },
    },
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

test('closer exams and a score below target raise daily attempts within the available question bank', () => {
  const near = dailyStudyGoals(base.realtime, base.preferences);
  const imminent = dailyStudyGoals(base.realtime, { ...base.preferences, examDate: '2026-12-30' });
  const far = dailyStudyGoals(base.realtime, { ...base.preferences, examDate: '2027-02-01' });
  const lowerTarget = dailyStudyGoals(base.realtime, { ...base.preferences, targetId: 'competent' });
  assert.ok(imminent['speaking:read-aloud'] > near['speaking:read-aloud']);
  assert.ok(near['speaking:read-aloud'] > far['speaking:read-aloud']);
  assert.ok(near['speaking:repeat-sentence'] > lowerTarget['speaking:repeat-sentence']);
  assert.equal(near['speaking:describe-image'], 1);
  assert.equal(near['speaking:retell-lecture'], undefined);
});

test('current practice highlights the lowest score and stops credit at its assigned goal', () => {
  const plan = buildDashboardStudyPlan(base);
  assert.equal(plan.focus.name, 'Repeat Sentence');
  assert.equal(plan.focus.score, 55);
  assert.equal(plan.targetScore, 88);
  assert.deepEqual(plan.rows.slice(0, 1).map(({ count, credited, goal }) => ({ count, credited, goal })), [{ count: 3, credited: 2, goal: 2 }]);
  const changed = buildDashboardStudyPlan({ ...base, preferences: { ...base.preferences, targetId: 'competent' } });
  assert.equal(changed.focus, undefined);
});

test('history uses the current overview and goal, with attempts fixed when the goal goes up or down', () => {
  const selectedDay = '2026-12-27';
  const practicedDates = new Set([selectedDay]);
  const completed = [];
  for (const goal of [4, 7, 3]) {
    const realtime = { ...base.realtime, studyPlans: { ...base.realtime.studyPlans, [today]: { 'speaking:repeat-sentence': goal } } };
    const previous = buildDashboardStudyPlan({ ...base, selectedDay, realtime });
    assert.equal(previous.isToday, false);
    assert.equal(previous.focus.name, 'Repeat Sentence');
    assert.equal(previous.targetScore, 88);
    const row = previous.rows.find(({ name }) => name === 'Repeat Sentence');
    assert.deepEqual({ count: row.count, credited: row.credited, goal: row.goal }, { count: 5, credited: Math.min(5, goal), goal });
    completed.push(practiceDayStatus(realtime, selectedDay, today, practicedDates));
  }
  assert.deepEqual(completed, ['completed', 'pending', 'completed']);
});

test('history without a saved plan uses the latest goal, while future days stay unopened', () => {
  const selectedDay = '2026-12-26';
  const realtime = { ...base.realtime, practiceByDate: { ...base.realtime.practiceByDate, [selectedDay]: { 'speaking:repeat-sentence': 4 } } };
  const previous = buildDashboardStudyPlan({ ...base, selectedDay, realtime });
  assert.equal(previous.rows.find(({ name }) => name === 'Repeat Sentence').goal, 4);
  assert.equal(practiceDayStatus(realtime, selectedDay, today, new Set([selectedDay])), 'pending');
  assert.equal(practiceDayStatus(realtime, '2026-12-25', today, new Set()), 'unopened');
  assert.equal(practiceDayStatus(realtime, '2026-12-29', today, new Set()), 'unopened');
  assert.equal(buildDashboardStudyPlan({ ...base, selectedDay: '2026-12-29' }), null);
});

test('missing practice data is not shown as zero and a default target is a suggestion', () => {
  const plan = buildDashboardStudyPlan({ ...base, preferences: undefined, realtime: undefined });
  assert.equal(plan.targetSaved, false);
  assert.equal(plan.daysUntilExam, null);
  assert.equal(plan.recentAverage, null);
  assert.ok(plan.rows.every(({ goal, count }) => goal === null && count === null));
});
