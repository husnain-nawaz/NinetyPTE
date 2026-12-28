import { getDataSource } from '../../config/database.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { dailyStudyGoals } from '../../shared/dashboardStudyGoals.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { readDashboardPreferences } from './dashboardPreferences.model.js';

const TABLE = 'daily_study_plans';
const matchingPreferences = (plan, preferences) => plan?.examDate === preferences.examDate && plan?.targetId === preferences.targetId;

function plansQuery(source, userId, track) {
  return source.getRepository(TABLE).createQueryBuilder('plan')
    .select(["DATE_FORMAT(plan.stat_date, '%Y-%m-%d') AS day", 'plan.plan_json AS snapshot'])
    .where('plan.user_id = :userId AND plan.track = :track', { userId, track })
    .andWhere(visibleLearningData(TABLE, 'plan'));
}

export async function readDailyStudyPlans(userId, summary, startedAt) {
  const { track, todayKey } = summary;
  const source = await getDataSource('stats');
  const [stored, preferences] = await Promise.all([
    readWithSchemaRecovery(() => plansQuery(source, userId, track).andWhere('plan.stat_date <= :todayKey', { todayKey }).getRawMany(),
      () => ensureTables('stats', [TABLE])),
    readDashboardPreferences(userId, track),
  ]);
  const plans = Object.fromEntries(stored.map(({ day, snapshot }) => [day, parseJsonColumn(snapshot)]));
  if (!matchingPreferences(plans[todayKey], preferences)) {
    plans[todayKey] = await saveLearningChange(userId, startedAt, async () => {
      const [row, current] = await Promise.all([
        plansQuery(source, userId, track).andWhere('plan.stat_date = :todayKey', { todayKey }).getRawOne(),
        readDashboardPreferences(userId, track),
      ]);
      const assigned = parseJsonColumn(row?.snapshot);
      if (matchingPreferences(assigned, current)) return assigned;

      const { examDate, targetId } = current;
      const snapshot = { examDate, targetId, goals: dailyStudyGoals(summary, current) };
      await source.getRepository(TABLE).createQueryBuilder().insert()
        .values({ user_id: userId, track, stat_date: todayKey, plan_json: snapshot })
        .orUpdate(['plan_json']).updateEntity(false).execute();
      return snapshot;
    });
  }
  return Object.fromEntries(Object.entries(plans).map(([day, snapshot]) => [day, snapshot?.goals ?? {}]));
}
