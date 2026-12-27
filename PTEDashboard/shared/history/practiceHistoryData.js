import { PRACTICE_SKILL_GROUPS } from '../../../backend/shared/practiceTasksMeta.js';
import { formatMMSS } from '../formatMMSS';

export const PRACTICE_HISTORY_PERIODS = [
  { id: 'custom', label: 'Custom', days: 60 },
  { id: 'today', label: 'Today', days: 0 },
  { id: '7d', label: 'Last 7 Days', days: 7 },
  { id: '15d', label: 'Last 15 Days', days: 15 },
  { id: '30d', label: 'Last 30 Days', days: 30 },
  { id: '60d', label: 'Last 60 Days', days: 60 },
];

export const TASK_BADGE_THEMES = {
  speaking: {
    codeBg: 'bg-[#eb8c44]',
    cardBg: 'bg-[#fdf4ee]',
    cardBorder: 'border-[#f7decb]',
    iconTint: 'text-[#eb8c44]',
  },
  writing: {
    codeBg: 'bg-[#3b82f6]',
    cardBg: 'bg-[#eff6ff]',
    cardBorder: 'border-[#d8e7fe]',
    iconTint: 'text-[#3b82f6]',
  },
  reading: {
    codeBg: 'bg-[#2fc860]',
    cardBg: 'bg-[#eefbf3]',
    cardBorder: 'border-[#cef2db]',
    iconTint: 'text-[#2fc860]',
  },
  listening: {
    codeBg: 'bg-[#1b4f82]',
    cardBg: 'bg-[#edf2f8]',
    cardBorder: 'border-[#d6e1ef]',
    iconTint: 'text-[#1b4f82]',
  },
};

const modules = PRACTICE_SKILL_GROUPS.flatMap(({ skill, tasks }) => tasks.map(task => ({ ...task, skill })));
const dayNumber = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;

export function getPracticeHistoryTask(code, skill) {
  return modules.find(task => task.code === code && (!skill || task.skill === skill)) ?? modules[1];
}

export function getPracticeHistoryOverview(track, attempts = []) {
  const isCore = track === 'core';
  const today = dayNumber(new Date());
  const days = new Map();
  for (const attempt of attempts) {
    const date = new Date(attempt.createdAt);
    const age = today - dayNumber(date);
    if (attempt.track !== track || !Number.isFinite(age) || age < 0 || age > 60) continue;
    const rows = days.get(age) ?? [];
    rows.push(attempt);
    days.set(age, rows);
  }
  const dateDays = [...days.entries()].sort(([left], [right]) => left - right).map(([daysAgo, rows]) => {
    const cards = modules.flatMap(task => {
      const count = rows.filter(row => row.skill === task.skill && row.taskSlug === task.slug).length;
      return count ? [{ ...task, practicedLabel: `Practiced ${count} Qs` }] : [];
    });
    const skillBreakdown = PRACTICE_SKILL_GROUPS.map(({ skill, label }) => {
      const entries = rows.filter(row => row.skill === skill);
      const duration = entries.reduce((sum, row) => sum + (Number(row.breakdown?.durationSeconds) || 0), 0);
      const scores = entries.reduce((sum, row) => sum + (Number(row.overallScore) || 0), 0);
      const avgScore = entries.length ? Math.round(scores / entries.length) : 0;
      return { skill: label, practiced: entries.length, timeSpent: formatMMSS(duration), avgScore, pct: Math.min(100, avgScore / 90 * 100) };
    });
    return {
      id: daysAgo,
      daysAgo,
      dateLabel: new Date(rows[0].createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }),
      totalPracticedLabel: `Total Practiced: ${rows.length} Qs`,
      cards,
      skillBreakdown,
      total: rows.length,
    };
  });

  const historyBasePath = isCore ? '/v1/core/practice-history' : '/v1/practice-history';
  return {
    recentAttempts: dateDays.reduce((sum, day) => sum + day.total, 0),
    backToDashboardPath: isCore ? '/v1/core/dashboard' : '/dashboard',
    sectionHistoryBasePath: isCore ? '/v1/core/section-practice-history' : '/v1/section-practice-history',
    historyBasePath,
    dateDays,
  };
}
