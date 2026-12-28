import { DASHBOARD_TARGET_SKILLS, getDashboardTarget } from './dashboardPreferences.js';
import { performanceTaskCode } from './performanceTasks.js';
import { getPracticeSkillGroupsForTrack } from './practiceTasksMeta.js';

const DAY_MS = 86_400_000;
const LONGER_TASKS = new Set(['retell-lecture', 'summarize-group-discussion', 'summarize-spoken-text']);

export function studyDaysUntilExam(today, examDate) {
  const exam = Date.parse(examDate);
  return Number.isFinite(exam) ? (exam - Date.parse(today)) / DAY_MS : null;
}

export function dailyStudyGoals({ track, todayKey, practiceByTask, analytics }, preferences) {
  const daysUntilExam = studyDaysUntilExam(todayKey, preferences.examDate);
  const pace = daysUntilExam === null || daysUntilExam < 0 || daysUntilExam > 7 ? 1 : daysUntilExam > 3 ? 2 : 3;
  const target = getDashboardTarget(track, preferences.targetId);
  const goals = {};
  for (const { skill, label, tasks } of getPracticeSkillGroupsForTrack(track)) {
    const targetScore = target.scores[DASHBOARD_TARGET_SKILLS.indexOf(label)];
    const skillScore = analytics.skillStats[label]?.score;
    for (const { slug } of tasks) {
      const key = `${skill}:${slug}`;
      const available = practiceByTask[key]?.total ?? 0;
      if (!available) continue;
      const score = analytics.scoresByCode[performanceTaskCode(skill, slug, track)] ?? skillScore;
      const gap = Number.isFinite(score) ? targetScore - score : 0;
      const extra = gap >= 15 ? 2 : gap > 0 ? 1 : 0;
      const base = skill === 'writing' || LONGER_TASKS.has(slug) ? 1 : 2;
      goals[key] = Math.min(available, base * pace + extra);
    }
  }
  return goals;
}

export function studyGoalProgress(goals, attempts) {
  const targets = Object.entries(goals ?? {});
  const completed = targets.filter(([key, goal]) => (attempts?.[key] ?? 0) >= goal).length;
  return { completed, total: targets.length };
}
