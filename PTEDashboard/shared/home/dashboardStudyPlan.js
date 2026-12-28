import { parseCalendarDay } from '../../../ApexPanel/components/adminCalendarDates.js';
import { DASHBOARD_TARGET_SKILLS, getDashboardTarget } from '../../../backend/shared/dashboardPreferences.js';
import { performanceTaskCode } from '../../../backend/shared/performanceTasks.js';

const DAY_MS = 86_400_000;
const REVIEW_DAYS = 7;
const LONGER_TASKS = new Set(['retell-lecture', 'summarize-group-discussion', 'summarize-spoken-text']);

export function buildDashboardStudyPlan({ track, skill, tasks, selectedDay, today, preferences, realtime }) {
  const exam = parseCalendarDay(preferences?.examDate);
  const daysUntilExam = exam ? (exam - parseCalendarDay(today)) / DAY_MS : null;
  const daysFromPracticeToExam = exam ? (exam - parseCalendarDay(selectedDay)) / DAY_MS : null;
  const isHistory = selectedDay < today;
  const isAfterExam = daysFromPracticeToExam !== null && daysFromPracticeToExam < 0 && daysUntilExam >= 0;
  const hasPracticeGoal = !isHistory && !isAfterExam;
  const isExamDay = daysFromPracticeToExam === 0;
  const isFinalWeek = daysFromPracticeToExam > 0 && daysFromPracticeToExam <= REVIEW_DAYS;
  const target = getDashboardTarget(track, preferences?.targetId);
  const targetScore = target.scores[DASHBOARD_TARGET_SKILLS.indexOf(skill)];
  const skillKey = skill.toLowerCase();
  const recentAverage = realtime?.analytics?.skillStats?.[skill]?.score ?? null;
  const datedTotals = realtime?.practiceByDate?.[selectedDay];
  const rows = tasks.map((task) => {
    const slug = task.to.split('/').at(-1);
    const key = `${skillKey}:${slug}`;
    const progress = realtime?.practiceByTask?.[key];
    const attempts = datedTotals?.[key] ?? (selectedDay === today ? progress?.today : undefined);
    const count = realtime ? attempts ?? 0 : null;
    const score = realtime?.analytics?.scoresByCode?.[performanceTaskCode(skillKey, slug, track)];
    const baseGoal = skill === 'Writing' || LONGER_TASKS.has(slug) ? 1 : 2;
    return { ...task, count, available: progress?.total, score, baseGoal };
  });
  const focus = hasPracticeGoal && !isExamDay
    ? rows.filter(({ available, score }) => available > 0 && Number.isFinite(score) && score < targetScore)
      .sort((a, b) => a.score - b.score)[0]
    : null;

  return {
    daysUntilExam, hasPracticeGoal, isAfterExam, isExamDay, isFinalWeek, recentAverage,
    targetScore, targetLabel: target.label, targetSaved: preferences?.targetSaved === true, focus,
    rows: rows.map((row) => {
      const suggested = row === focus ? row.baseGoal + 1 : isExamDay || isFinalWeek ? 1 : row.baseGoal;
      const goal = hasPracticeGoal && row.available > 0 ? Math.min(row.available, suggested) : null;
      return { ...row, goal };
    }),
  };
}
