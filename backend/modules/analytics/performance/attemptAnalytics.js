import { performanceTaskCode } from '../../../shared/performanceTasks.js';
import { getPracticeSkillGroupsForTrack } from '../../../shared/practiceTasksMeta.js';
import { HOME_PRACTICE_DAYS } from '../../../shared/dashboardPreferences.js';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const skills = ['speaking', 'writing', 'reading', 'listening'];
const titleCase = (value) => value[0].toUpperCase() + value.slice(1);
const dateKey = (value) => new Date(value).toISOString().slice(0, 10);
const shortDate = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: '2-digit', timeZone: 'UTC' });
const longDate = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const taskKey = ({ skill, taskSlug }) => `${skill}:${taskSlug}`;

function durationLabel(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function metrics(rows) {
  const scores = rows.filter(({ score }) => score !== null);
  const seconds = rows.reduce((sum, row) => sum + row.seconds, 0);
  return { seconds, average: scores.length ? Math.round(scores.reduce((sum, row) => sum + row.score, 0) / scores.length) : null };
}

function uniqueQuestions(rows) {
  return new Set(rows.map((row) => `${taskKey(row)}:${row.questionCode}`)).size;
}

function countProgress(total, count) {
  const done = Math.min(total, count);
  return { count: total, done, pct: total ? Math.round(done / total * 100) : 0 };
}

function bestStreak(dateKeys) {
  let best = 0;
  let streak = 0;
  let previous = 0;
  for (const key of dateKeys) {
    const time = Date.parse(key);
    streak = time - previous === DAY_MS ? streak + 1 : 1;
    best = Math.max(best, streak);
    previous = time;
  }
  return best;
}

export function summarizePractice({ track, questions, attempts, timeframe, questionFilter, homeTimeframe, nowMs, offsetMs, includeDailyPractice }) {
  const localNow = nowMs + offsetMs;
  const today = dateKey(localNow);
  const dayStart = Date.parse(today);
  const days = Number(/^Last (1|7|15|30|60) days?$/.exec(timeframe)?.[1] ?? 30);
  const start = dayStart - (days - 1) * DAY_MS;
  const matchesFilter = (question) => questionFilter === 'Prediction' ? Boolean(question?.isPrediction)
    : questionFilter === 'New' ? Boolean(question?.isNew) : true;
  const practiceByTask = Object.fromEntries(getPracticeSkillGroupsForTrack(track).flatMap(({ skill, tasks }) => (
    tasks.map(({ slug }) => [`${skill}:${slug}`, { total: 0, done: 0, today: 0 }])
  )));
  const activeQuestions = questions.filter((question) => Object.hasOwn(practiceByTask, taskKey(question))).map((question) => ({
    ...question, isNew: new Date(question.createdAt).getTime() >= nowMs - 14 * DAY_MS,
  }));
  const byQuestion = new Map(activeQuestions.map((question) => [`${taskKey(question)}:${question.questionCode}`, question]));
  const rows = attempts.flatMap((attempt) => {
    const time = new Date(attempt.createdAt).getTime() + offsetMs;
    if (!Number.isFinite(time) || time > localNow || !Object.hasOwn(practiceByTask, taskKey(attempt))) return [];
    const score = attempt.score == null || !Number.isFinite(Number(attempt.score)) ? null : Math.max(0, Math.min(90, Number(attempt.score)));
    return [{ ...attempt, time, score, seconds: Math.max(0, Math.round(Number(attempt.seconds) || 0)) }];
  });
  const todayRows = rows.filter(({ time }) => time >= dayStart);
  for (const row of todayRows) practiceByTask[taskKey(row)].today += 1;
  const homeDays = Object.hasOwn(HOME_PRACTICE_DAYS, homeTimeframe) ? HOME_PRACTICE_DAYS[homeTimeframe] : { Weekly: 7, Monthly: 30 }[homeTimeframe];
  const homeRows = rows.filter((row) => (!homeDays || row.time >= dayStart - (homeDays - 1) * DAY_MS) && byQuestion.has(`${taskKey(row)}:${row.questionCode}`));
  const visibleRows = rows.filter((row) => row.time >= start && matchesFilter(byQuestion.get(`${taskKey(row)}:${row.questionCode}`)));
  const filteredQuestions = activeQuestions.filter(matchesFilter);

  const todaysSkills = {};
  const skillStats = {};
  const topSummaryCounts = {};
  for (const skill of skills) {
    const todaySkill = todayRows.filter((row) => row.skill === skill);
    const { average, seconds } = metrics(todaySkill);
    todaysSkills[skill] = {
      practiced: todaySkill.length, avgScoreNum: average ?? 0, avgScore: average === null ? null : `${average}/90`,
      scorePct: Math.round((average ?? 0) / 90 * 100), totalSeconds: seconds, time: durationLabel(seconds),
    };
    const rangeSkill = visibleRows.filter((row) => row.skill === skill);
    const range = metrics(rangeSkill);
    const count = filteredQuestions.filter((row) => row.skill === skill).length;
    skillStats[titleCase(skill)] = {
      score: range.average, attempted: uniqueQuestions(rangeSkill), totalQuestions: count, timeFormatted: durationLabel(range.seconds),
    };
    topSummaryCounts[skill] = countProgress(activeQuestions.filter((row) => row.skill === skill).length,
      uniqueQuestions(homeRows.filter((row) => row.skill === skill)));
  }
  topSummaryCounts.predictions = countProgress(activeQuestions.filter((row) => row.isPrediction).length,
    uniqueQuestions(homeRows.filter((row) => byQuestion.get(`${taskKey(row)}:${row.questionCode}`)?.isPrediction)));

  for (const question of activeQuestions) practiceByTask[taskKey(question)].total += 1;
  for (const row of new Map(homeRows.map((attempt) => [`${taskKey(attempt)}:${attempt.questionCode}`, attempt])).values()) {
    practiceByTask[taskKey(row)].done += 1;
  }
  const byCode = new Map();
  for (const row of visibleRows) {
    const code = performanceTaskCode(row.skill, row.taskSlug, track);
    if (!byCode.has(code)) byCode.set(code, []);
    byCode.get(code).push(row);
  }
  const byCodeMetrics = [...byCode].map(([code, items]) => [code, metrics(items)]);
  const scoresByCode = Object.fromEntries(byCodeMetrics.map(([code, value]) => [code, value.average]));
  const timesByCode = Object.fromEntries(byCodeMetrics.map(([code, value]) => [code, value.seconds]));

  const bucketMs = days === 1 ? 4 * HOUR_MS : (days === 60 ? 6 : 1) * DAY_MS;
  const bucketCount = Math.ceil(days * DAY_MS / bucketMs);
  const seriesBySkill = Object.fromEntries(skills.map((skill) => [titleCase(skill), Array(bucketCount).fill(null)]));
  const buckets = Array.from({ length: bucketCount }, () => ({}));
  for (const row of visibleRows) {
    const bucket = buckets[Math.floor((row.time - start) / bucketMs)];
    (bucket[row.skill] ??= []).push(row);
  }
  const dates = buckets.map((bucket, index) => {
    for (const skill of skills) seriesBySkill[titleCase(skill)][index] = metrics(bucket[skill] ?? []).average;
    return days === 1 ? `${String(index * 4).padStart(2, '0')}:00` : shortDate.format(start + (index + 1) * bucketMs - DAY_MS);
  });

  const dateCounts = new Map();
  for (const row of rows) {
    const date = dateKey(row.time);
    if (!dateCounts.has(date)) dateCounts.set(date, {});
    if (includeDailyPractice) {
      const totals = dateCounts.get(date);
      const key = taskKey(row);
      totals[key] = (totals[key] ?? 0) + 1;
    }
  }
  const activityDates = [...dateCounts.keys()].sort();
  const todayMetrics = metrics(todayRows);
  const todayAverageTimeSec = todayRows.length ? Math.round(todayMetrics.seconds / todayRows.length) : 0;
  return {
    track, todayKey: today, lastUpdatedLabel: longDate.format(localNow), topSummaryCounts, todaysSkills, practiceByTask,
    todayAverageScore: todayMetrics.average === null ? null : `${todayMetrics.average}/90`, todayAverageScoreNum: todayMetrics.average ?? 0,
    todayAverageTime: durationLabel(todayAverageTimeSec), todayAverageTimeSec, todayTotalCount: todayRows.length,
    bestStreakDays: bestStreak(activityDates), practicedDateKeys: activityDates,
    ...(includeDailyPractice && { practiceByDate: Object.fromEntries(dateCounts) }),
    analytics: { timeframe, questionFilter, attemptCount: visibleRows.length,
      timeline: { rangeLabel: `${longDate.format(start)} to ${longDate.format(localNow)}`, dates, seriesBySkill }, scoresByCode, timesByCode, skillStats },
  };
}

export function summarizeMockCatalog(catalog, completed) {
  const modes = { full: { done: 0, total: 0 }, sectional: { done: 0, total: 0 }, timed_sectional: { done: 0, total: 0 } };
  const completedCodes = new Set(completed.map(({ blueprintCode }) => blueprintCode));
  for (const { mode, blueprintCode } of catalog) {
    modes[mode].total += 1;
    if (completedCodes.has(blueprintCode)) modes[mode].done += 1;
  }
  return modes;
}
