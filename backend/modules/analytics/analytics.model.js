import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';

/**
 * Ensures analytics & daily progress snapshot tables exist inside `u340392193_npte_stats`.
 */
export async function ensureStatsTables() {
  await ensureTables('stats', ['daily_progress_stats', 'skill_analytics_snapshots', 'daily_study_plans']);
}

export async function getUserDashboardStats(userId, track = 'academic') {
  const source = await getDataSource('stats');
  const safeTrack = track === 'core' ? 'core' : 'academic';
  const dailyRows = await source.getRepository('daily_progress_stats').createQueryBuilder()
    .select([
      'stat_date AS statDate', 'speaking_count AS speakingCount', 'speaking_seconds AS speakingSeconds',
      'speaking_avg AS speakingAvg', 'writing_count AS writingCount', 'writing_seconds AS writingSeconds',
      'writing_avg AS writingAvg', 'reading_count AS readingCount', 'reading_seconds AS readingSeconds',
      'reading_avg AS readingAvg', 'listening_count AS listeningCount', 'listening_seconds AS listeningSeconds',
      'listening_avg AS listeningAvg', 'total_avg_score AS totalAvgScore', 'updated_at AS updatedAt',
    ])
    .where('user_id = :userId AND track = :safeTrack', scalarFields({ userId, safeTrack }))
    .andWhere(visibleLearningData('daily_progress_stats'))
    .orderBy('stat_date', 'DESC')
    .limit(30)
    .getRawMany();

  const snapshots = await source.getRepository('skill_analytics_snapshots').createQueryBuilder()
    .select([
      'period_key AS periodKey', 'metrics_json AS metrics', 'updated_at AS updatedAt',
    ])
    .where('user_id = :userId AND track = :safeTrack', scalarFields({ userId, safeTrack }))
    .andWhere(visibleLearningData('skill_analytics_snapshots'))
    .getRawMany();

  return {
    track: safeTrack,
    dailyProgress: dailyRows,
    snapshots: snapshots.map((row) => ({ ...row, metrics: parseJsonColumn(row.metrics, {}) })),
  };
}

export async function recordDailyProgress(userId, payload) {
  const source = await getDataSource('stats');
  const statDate = payload.statDate || new Date().toISOString().slice(0, 10);
  const track = payload.track === 'core' ? 'core' : 'academic';

  return source.transaction(async manager => {
    await manager.createQueryBuilder().insert().into('daily_progress_stats')
      .values(scalarFields({
        user_id: userId,
        stat_date: statDate,
        track,
        speaking_count: Number(payload.speakingCount) || 0,
        speaking_seconds: Number(payload.speakingSeconds) || 0,
        speaking_avg: Number(payload.speakingAvg) || 0,
        writing_count: Number(payload.writingCount) || 0,
        writing_seconds: Number(payload.writingSeconds) || 0,
        writing_avg: Number(payload.writingAvg) || 0,
        reading_count: Number(payload.readingCount) || 0,
        reading_seconds: Number(payload.readingSeconds) || 0,
        reading_avg: Number(payload.readingAvg) || 0,
        listening_count: Number(payload.listeningCount) || 0,
        listening_seconds: Number(payload.listeningSeconds) || 0,
        listening_avg: Number(payload.listeningAvg) || 0,
        total_avg_score: Number(payload.totalAvgScore) || 0,
      }))
      .orUpdate(['speaking_count', 'speaking_seconds', 'speaking_avg', 'writing_count', 'writing_seconds', 'writing_avg', 'reading_count', 'reading_seconds', 'reading_avg', 'listening_count', 'listening_seconds', 'listening_avg', 'total_avg_score'])
      .updateEntity(false).execute();

    if (payload.metrics) {
      await manager.createQueryBuilder().insert().into('skill_analytics_snapshots')
        .values(scalarFields({
          user_id: userId,
          track,
          period_key: payload.periodKey || 'all_time',
          metrics_json: serializeJsonParam(payload.metrics, {}),
        }))
        .orUpdate(['metrics_json'])
        .updateEntity(false).execute();
    }

    return { statDate, track };
  });
}
