import { DASHBOARD_TARGET_SKILLS, getDashboardTarget } from '../../../backend/shared/dashboardPreferences.js';
import { studyDaysUntilExam } from '../../../backend/shared/dashboardStudyGoals.js';
import { performanceTaskCode } from '../../../backend/shared/performanceTasks.js';

export function buildDashboardStudyPlan({ track, skill, tasks, selectedDay, today, preferences, realtime }) {
  const isToday = selectedDay === today;
  if (selectedDay > today) return null;

  const daysUntilExam = studyDaysUntilExam(today, preferences?.examDate);
  const target = getDashboardTarget(track, preferences?.targetId);
  const targetScore = target.scores[DASHBOARD_TARGET_SKILLS.indexOf(skill)];
  const skillKey = skill.toLowerCase();
  const recentAverage = realtime?.analytics?.skillStats?.[skill]?.score ?? null;
  const datedTotals = realtime?.practiceByDate?.[selectedDay];
  const goals = realtime?.studyPlans?.[selectedDay];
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
  const focus = isToday
    ? rows.filter(({ available, score }) => available > 0 && Number.isFinite(score) && score < targetScore)
      .sort((a, b) => a.score - b.score)[0]
    : null;

  return {
    isToday, daysUntilExam, recentAverage, hasSnapshot: goals != null,
    targetScore, targetLabel: target.label, targetSaved: preferences?.targetSaved === true, focus,
    rows,
  };
}
