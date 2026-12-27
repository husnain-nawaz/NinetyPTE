import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { getPredictionCalendar } from '../../shared/predictionCalendar.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { listBlockedLearningOwners } from '../learning-data/learningDataAccess.js';

const table = 'question_appearances';
let schemaReady;

export function ensureQuestionAppearanceTable() {
  schemaReady ??= ensureTables('practice', [table]).catch((error) => {
    schemaReady = undefined;
    throw error;
  });
  return schemaReady;
}

async function repository() {
  await ensureQuestionAppearanceTable();
  return (await getDataSource('practice')).getRepository(table);
}

export async function listAppearanceSignals({ track, skill, taskSlug }, { ids, recentOnly = false, dates = getPredictionCalendar() } = {}) {
  if (ids && !ids.length) return new Map();
  const [repo, blocked] = await Promise.all([repository(), listBlockedLearningOwners()]);
  const query = repo.createQueryBuilder('report')
    .select('report.question_id', 'questionId')
    .addSelect('COUNT(*)', 'count')
    .addSelect('COUNT(DISTINCT CASE WHEN report.exam_date >= :recentSince THEN report.user_id END)', 'recentReporters')
    .addSelect('COUNT(DISTINCT CASE WHEN report.exam_date >= :weekSince THEN report.user_id END)', 'weeklyReporters')
    .where('report.track = :track AND report.exam_date <= :today', { track, ...dates })
    .andWhere(visibleLearningData(table, 'report'))
    .groupBy('report.question_id');
  if (blocked.length) query.andWhere('report.user_id NOT IN (:...blocked)', { blocked });
  if (skill && taskSlug) query.andWhere('report.skill = :skill AND report.task_slug = :taskSlug', { skill, taskSlug });
  if (ids) query.andWhere('report.question_id IN (:...ids)', { ids });
  if (recentOnly) query.andWhere('report.exam_date >= :recentSince');
  const rows = await query.getRawMany();
  return new Map(rows.map(({ questionId, count, recentReporters, weeklyReporters }) => [
    Number(questionId), { count: Number(count), recentReporters: Number(recentReporters), weeklyReporters: Number(weeklyReporters) },
  ]));
}

export async function getAppearanceHistory(track, questionId, userId, today) {
  const [repo, blocked] = await Promise.all([repository(), listBlockedLearningOwners()]);
  const query = repo.createQueryBuilder('report')
    .select("DATE_FORMAT(report.exam_date, '%Y-%m-%d')", 'date')
    .addSelect('COUNT(*)', 'count')
    .addSelect('MAX(report.user_id = :userId)', 'reportedByYou')
    .where('report.track = :track AND report.question_id = :questionId AND report.exam_date <= :today', { track, questionId, userId, today })
    .andWhere(visibleLearningData(table, 'report'))
    .groupBy('report.exam_date')
    .orderBy('report.exam_date', 'DESC');
  if (blocked.length) query.andWhere('report.user_id NOT IN (:...blocked)', { blocked });
  const rows = await query.getRawMany();
  const dates = rows.map(({ date, count, reportedByYou }) => ({ date, count: Number(count), reportedByYou: Boolean(Number(reportedByYou)) }));
  return { today, count: dates.reduce((total, date) => total + date.count, 0), dates };
}

export async function saveQuestionAppearance({ track, skill, taskSlug }, questionId, userId, examDate) {
  const repo = await repository();
  try {
    await repo.insert({ track, question_id: questionId, user_id: userId, exam_date: examDate, skill, task_slug: taskSlug });
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    return false;
  }
  return true;
}

export async function removeQuestionAppearance(track, questionId, userId, examDate) {
  await (await repository()).createQueryBuilder().delete().where('track = :track AND question_id = :questionId AND user_id = :userId AND exam_date = :examDate',
    { track, questionId, userId, examDate }).andWhere(visibleLearningData(table)).execute();
}
