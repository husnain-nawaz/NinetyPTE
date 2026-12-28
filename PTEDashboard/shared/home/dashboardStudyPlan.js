import { DASHBOARD_TARGET_SKILLS, getDashboardTarget } from '../../../backend/shared/dashboardPreferences.js';
import { studyDaysUntilExam, studyGoalProgress } from '../../../backend/shared/dashboardStudyGoals.js';
import { performanceTaskCode } from '../../../backend/shared/performanceTasks.js';

export function practiceDayStatus(realtime, day, today, practiceDates) {
  if (day > today) return 'unopened';
  const practiced = practiceDates.has(day);
  const goals = realtime?.studyPlans?.[today];
  if (goals && (day === today || practiced || Object.keys(realtime.studyPlans[day] ?? {}).length > 0)) {
    const { total, completed } = studyGoalProgress(goals, realtime.practiceByDate?.[day]);
    if (total) return completed === total ? 'completed' : 'pending';
  }
  if (practiced) return 'practiced';
  return day === today ? 'pending' : 'unopened';
}

export function buildDashboardStudyPlan({ track, skill, tasks, selectedDay, today, preferences, realtime }) {
  const isToday = selectedDay === today;
  if (selectedDay > today) return null;

  const daysUntilExam = studyDaysUntilExam(today, preferences?.examDate);
  const target = getDashboardTarget(track, preferences?.targetId);
  const targetScore = target.scores[DASHBOARD_TARGET_SKILLS.indexOf(skill)];
  const skillKey = skill.toLowerCase();
  const recentAverage = realtime?.analytics?.skillStats?.[skill]?.score ?? null;
  const datedTotals = realtime?.practiceByDate?.[selectedDay];
  const goals = realtime?.studyPlans?.[today];
  const rows = tasks.map((task) => {
    const slug = task.to.split('/').at(-1);
    const key = `${skillKey}:${slug}`;
    const progress = realtime?.practiceByTask?.[key];
    const attempts = datedTotals?.[key] ?? (isToday && realtime?.todayKey === today ? progress?.today : undefined);
    const count = realtime ? attempts ?? 0 : null;
    const score = realtime?.analytics?.scoresByCode?.[performanceTaskCode(skillKey, slug, track)];
    const goal = goals?.[key] ?? null;
    const credited = goal !== null && count !== null ? Math.min(count, goal) : count;
    return { ...task, key, count, credited, available: progress?.total, score, goal };
  });
  const focus = rows.filter(({ available, score }) => available > 0 && Number.isFinite(score) && score < targetScore)
    .sort((a, b) => a.score - b.score)[0];

  return {
    isToday, daysUntilExam, recentAverage, hasCurrentPlan: goals != null,
    targetScore, targetLabel: target.label, targetSaved: preferences?.targetSaved === true, focus,
    rows,
  };
}
