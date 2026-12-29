import { getDataSource } from '../../config/database.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { asyncHandler, sendError } from '../../shared/apiResponse.js';
import { FREE_DAILY_PRACTICE_LIMIT, PRACTICE_DAILY_LIMIT_REACHED } from '../../shared/practiceSubmissionLimit.js';
import { readPremiumAccounts } from '../billing/premiumAccess.model.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';

const dayMs = 86_400_000;
const pakistanOffsetMs = 5 * 3_600_000;
const unlimitedQuota = { unlimited: true, dailyLimit: null, usedToday: null, remaining: null, resetAt: null };

export function practiceDayBounds(now = Date.now()) {
  const start = Math.floor((Number(now) + pakistanOffsetMs) / dayMs) * dayMs - pakistanOffsetMs;
  return [new Date(start), new Date(start + dayMs)];
}

class PracticeLimitError extends Error {
  constructor(quota) {
    super(`You've used all ${FREE_DAILY_PRACTICE_LIMIT} free practice submissions today. Choose a subscription or try again tomorrow.`);
    this.quota = quota;
  }
}

async function countSubmissions(database, table, userId, start, end) {
  const source = await getDataSource(database);
  // A history reset hides scores without restoring credits already used that day.
  const [row] = await readWithSchemaRecovery(() => source.query(`SELECT COUNT(*) AS used FROM ${table}
    WHERE user_id = ? AND created_at >= ? AND created_at < ?${table === 'ai_evaluations' ? " AND source_type = 'practice'" : ''}`,
  [userId, start, end]), () => ensureTables(database, [table]));
  return Number(row.used);
}

export async function requirePracticeSubmissionCredit(user, now = new Date()) {
  if (user.role === 'superadmin') return unlimitedQuota;
  const access = (await readPremiumAccounts([user.id], undefined, Number(now))).get(Number(user.id));
  if (access.subscription) return unlimitedQuota;

  const [start, end] = practiceDayBounds(now);
  const [evaluations, attempts] = await Promise.all([
    countSubmissions('aiEval', 'ai_evaluations', user.id, start, end),
    countSubmissions('practice', 'practice_attempts', user.id, start, end),
  ]);
  const usedToday = evaluations + attempts;
  const quota = {
    unlimited: false, dailyLimit: FREE_DAILY_PRACTICE_LIMIT, usedToday,
    remaining: Math.max(0, FREE_DAILY_PRACTICE_LIMIT - usedToday), resetAt: end.toISOString(),
  };
  if (!quota.remaining) throw new PracticeLimitError(quota);
  return quota;
}

export function savePracticeSubmission(user, startedAt, persist) {
  // All practice entry points recheck the same quota while holding the existing per-account learning lock.
  return saveLearningChange(user.id, startedAt, async () => {
    const acceptedAt = new Date();
    const quota = await requirePracticeSubmissionCredit(user, acceptedAt);
    const result = await persist(acceptedAt);
    return {
      ...result,
      quota: quota.unlimited ? quota : { ...quota, usedToday: quota.usedToday + 1, remaining: quota.remaining - 1 },
    };
  });
}

export const practiceSubmissionHandler = (handler) => asyncHandler(async (req, res) => {
  try {
    return await handler(req, res);
  } catch (error) {
    if (!(error instanceof PracticeLimitError)) throw error;
    return sendError(res, error.message, 429, { code: PRACTICE_DAILY_LIMIT_REACHED, ...error.quota });
  }
});
