import { getDataSource } from '../../config/database.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { asyncHandler, sendError } from '../../shared/apiResponse.js';

const transitions = "status IN ('hiding', 'restoring')";
let resetSchema;

export function ensureResetSchema() {
  resetSchema ??= ensureTables('auth', ['learning_data_resets', 'learning_recovery_referrals', 'learning_recovery_decisions']).catch(error => {
    resetSchema = undefined;
    throw error;
  });
  return resetSchema;
}

export async function getLearningAccessBlock(userId) {
  const source = await getDataSource('auth');
  const [row] = await readWithSchemaRecovery(() => source.query(`SELECT CASE WHEN active_profile_user_id IS NOT NULL THEN 'profile' ELSE 'learning' END AS kind
    FROM learning_data_resets
    WHERE active_profile_user_id = ? OR (active_user_id = ? AND ${transitions})
      OR (replacement_user_id = ? AND status = 'restoring')
    ORDER BY active_profile_user_id DESC LIMIT 1`, [userId, userId, userId]), ensureResetSchema);
  return row?.kind ?? null;
}

export async function getExternalRecordingCutoffs(userId) {
  await ensureResetSchema();
  const source = await getDataSource('auth');
  const [cutoffs] = await source.query(`SELECT MAX(requested_at) AS hiddenThrough,
    MAX(CASE WHEN status = 'purged' THEN requested_at END) AS purgedThrough
    FROM learning_data_resets WHERE user_id = ? AND kind = 'learning'
      AND status IN ('hiding', 'pending', 'restoring', 'purging', 'purged')`, [userId]);
  return cutoffs;
}

export async function listBlockedLearningOwners(owners) {
  if (owners?.length === 0) return [];
  await ensureResetSchema();
  const source = await getDataSource('auth');
  const scope = column => owners ? `${column} IN (${owners.map(() => '?').join(', ')})` : `${column} IS NOT NULL`;
  const rows = await source.query(`SELECT active_profile_user_id AS id FROM learning_data_resets WHERE ${scope('active_profile_user_id')}
    UNION SELECT active_user_id FROM learning_data_resets WHERE ${scope('active_user_id')} AND ${transitions}
    UNION SELECT replacement_user_id FROM learning_data_resets WHERE ${scope('replacement_user_id')} AND status = 'restoring'`,
  owners ? [...owners, ...owners, ...owners] : []);
  return rows.map(row => Number(row.id));
}

export const requireLiveLearning = asyncHandler(async (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  req.learningStartedAt = new Date();
  if (await getLearningAccessBlock(req.user.id)) {
    return sendError(res, 'Learning history is being updated. Please try again shortly.', 409);
  }
  return next();
});
