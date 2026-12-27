import { PRACTICE_SKILL_GROUPS } from '../../../backend/shared/practiceTasksMeta.js';
import { formatMMSS } from '../formatMMSS.js';
import { localPracticeDay } from './practiceHistoryDates.js';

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

export function getPracticeHistoryTask(code, skill) {
  return modules.find(task => task.code === code && (!skill || task.skill === skill)) ?? modules[1];
}

export function getPracticeHistoryOverview(track, attempts = []) {
  const isCore = track === 'core';
  const days = new Map();
  for (const attempt of attempts) {
    const date = new Date(attempt.createdAt);
    if (attempt.track !== track || !Number.isFinite(date.getTime())) continue;
    const day = localPracticeDay(date);
    const rows = days.get(day) ?? [];
    rows.push(attempt);
    days.set(day, rows);
  }
  const dateDays = [...days.keys()].sort().reverse().map((day) => {
    const rows = days.get(day);
    const cards = modules.flatMap(task => {
      const count = rows.filter(row => row.skill === task.skill && row.taskSlug === task.slug).length;
      return count ? [{ ...task, attemptCount: count, practicedLabel: `Practiced ${count} Qs` }] : [];
    });
    const skillBreakdown = PRACTICE_SKILL_GROUPS.map(({ skill, label }) => {
      const entries = rows.filter(row => row.skill === skill);
      const duration = entries.reduce((sum, row) => sum + (Number(row.breakdown?.durationSeconds) || 0), 0);
      const scores = entries.reduce((sum, row) => sum + (Number(row.overallScore) || 0), 0);
      const avgScore = entries.length ? Math.round(scores / entries.length) : 0;
      return { skill: label, practiced: entries.length, timeSpent: formatMMSS(duration), avgScore, pct: Math.min(100, avgScore / 90 * 100) };
    });
    return {
      id: day,
      dateLabel: new Date(rows[0].createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }),
      totalPracticedLabel: `Total Practiced: ${rows.length} Qs`,
      cards,
      skillBreakdown,
      total: rows.length,
    };
  });

  const historyBasePath = isCore ? '/v1/core/practice-history' : '/v1/practice-history';
  return {
    backToDashboardPath: isCore ? '/v1/core/dashboard' : '/dashboard',
    sectionHistoryBasePath: isCore ? '/v1/core/section-practice-history' : '/v1/section-practice-history',
    historyBasePath,
    dateDays,
  };
}
