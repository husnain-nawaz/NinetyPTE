import { getDataSource } from '../../config/database.js';
import { getRecoverySubscriptionHistory } from '../auth/userDirectoryData.js';
import { ensureSupportTables } from '../support/supportAccess.js';
import { ensureResetSchema, hasRecoverableLearningRows } from './learningDataReset.js';

const failure = (message, statusCode = 409) => Object.assign(new Error(message), { statusCode });
const queueFrom = `FROM learning_recovery_referrals q
  JOIN learning_data_resets r ON r.id = q.reset_id
  JOIN users u ON u.id = r.user_id`;
const queueFields = `r.id AS resetId, r.user_id AS userId, r.status AS resetStatus, r.requested_at AS resetAt,
  r.purge_at AS deadline, r.restored_at AS restoredAt, r.recovery_reference AS recoveryReference,
  u.name, u.email, q.case_id AS caseId, q.reason, q.referred_at AS referredAt,
  q.declined_at AS declinedAt, q.decline_reason AS declineReason`;
const active = `q.declined_at IS NULL AND (r.status = 'restoring' OR
  (r.status = 'pending' AND r.purge_at > UTC_TIMESTAMP(3)))`;
const queueViews = {
  active: { where: active, order: 'r.purge_at ASC, r.id ASC' },
  restored: { where: "r.status = 'restored'", order: 'r.restored_at DESC, r.id DESC' },
  closed: { where: `r.status <> 'restored' AND NOT (${active})`, order: 'COALESCE(q.declined_at, r.purge_at) DESC, r.id DESC' },
};
const reviewOpen = `r.status = 'pending' AND r.purge_at > UTC_TIMESTAMP(3) AND q.declined_at IS NULL`;
const format = row => ({ ...row, resetId: String(row.resetId) });
const caseResetFrom = `FROM support_cases c JOIN users u ON u.email = c.customer_email
  JOIN learning_data_resets r ON r.active_user_id = u.id`;
const eligibleCase = `c.id = ? AND c.retention_state = 'active' AND NULLIF(TRIM(c.reference), '') IS NOT NULL
  AND u.account_deleted_at IS NULL AND c.updated_at >= r.requested_at AND r.purge_at > UTC_TIMESTAMP(3)`;

export async function referLearningRecovery(manager, caseId, agentId, reason) {
  const [reset] = await manager.query(`SELECT r.id AS id, r.user_id AS userId, q.reset_id AS existing
    ${caseResetFrom} LEFT JOIN learning_recovery_referrals q ON q.reset_id = r.id
    WHERE ${eligibleCase} AND r.status = 'pending'`, [caseId]);
  if (!reset) {
    throw failure('Use an active Tawk case with the student’s account email and conversation reference. The account must have a reset within the recovery window.');
  }
  if (reset.existing) throw failure('This reset already has a recovery referral.');
  if (!await hasRecoverableLearningRows(reset.userId, String(reset.id))) {
    throw failure('No learning records remain within retention for this reset.');
  }
  try {
    const result = await manager.query(`INSERT INTO learning_recovery_referrals
        (reset_id, case_id, reason, referred_by, referred_at)
      SELECT r.id, c.id, ?, ?, UTC_TIMESTAMP(3) ${caseResetFrom}
      WHERE ${eligibleCase} AND r.id = ? AND r.status = 'pending'`, [reason, agentId, caseId, reset.id]);
    if (!result.affectedRows) throw failure('This reset is no longer eligible for a recovery referral.');
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw failure('This reset already has a recovery referral.');
    throw error;
  }
}

export async function getCaseRecoveryReferral(caseId) {
  await ensureResetSchema();
  const source = await getDataSource('auth');
  const [recovery] = await source.query(`SELECT CASE WHEN q.declined_at IS NOT NULL THEN 'declined'
      WHEN q.case_id IS NOT NULL OR r.status = 'restoring' THEN 'queued' ELSE 'eligible' END AS status
    ${caseResetFrom}
    LEFT JOIN learning_recovery_referrals q ON q.reset_id = r.id
    WHERE ${eligibleCase} AND r.status IN ('pending', 'restoring')`, [caseId]);
  return recovery ?? null;
}

export async function listLearningRecoveryQueue(view, requestedPage, pageSize) {
  if (!Object.hasOwn(queueViews, view)) throw failure('Choose a recovery queue view.', 400);
  await ensureResetSchema();
  const { where, order } = queueViews[view];
  const source = await getDataSource('auth');
  const [count] = await source.query(`SELECT COUNT(*) AS total ${queueFrom} WHERE ${where}`);
  const total = Number(count.total);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const rows = total ? await source.query(`SELECT ${queueFields} ${queueFrom} WHERE ${where}
    ORDER BY ${order} LIMIT ? OFFSET ?`, [pageSize, (page - 1) * pageSize]) : [];
  return { items: rows.map(format), total, totalPages, page, pageSize };
}

export async function readLearningRecoveryReferral(resetId) {
  await Promise.all([ensureResetSchema(), ensureSupportTables()]);
  const source = await getDataSource('auth');
  const [row] = await source.query(`SELECT ${queueFields}, u.created_at AS accountCreatedAt, u.account_deleted_at AS accountDeletedAt,
    u.last_login_at AS lastLoginAt,
    (u.student_restricted AND (u.student_restricted_until IS NULL OR u.student_restricted_until > UTC_TIMESTAMP())) AS studentRestricted,
    u.student_restricted_until AS studentRestrictedUntil,
    c.title AS caseTitle, c.description AS caseSummary, c.reference AS tawkReference, c.customer_email AS caseEmail,
    agent.name AS referredBy, restorer.name AS restoredBy, decliner.name AS declinedBy,
    (${reviewOpen}) AS canReview,
    (c.id IS NOT NULL AND c.retention_state = 'active' AND c.customer_email = u.email
      AND NULLIF(TRIM(c.reference), '') IS NOT NULL AND c.updated_at >= r.requested_at) AS caseMatches
    ${queueFrom}
    LEFT JOIN support_cases c ON c.id = q.case_id
    LEFT JOIN users agent ON agent.id = q.referred_by
    LEFT JOIN users restorer ON restorer.id = r.restored_by
    LEFT JOIN users decliner ON decliner.id = q.declined_by
    WHERE r.id = ?`, [resetId]);
  if (!row) throw failure('Recovery referral not found.', 404);
  return format({ ...row, canReview: Boolean(Number(row.canReview)), caseMatches: Boolean(Number(row.caseMatches)) });
}

export async function getLearningRecoveryDetails(resetId, subscriptionPage) {
  const row = await readLearningRecoveryReferral(resetId);
  const [subscriptions, canRestore] = await Promise.all([
    getRecoverySubscriptionHistory(row.userId, subscriptionPage),
    row.canReview && row.caseMatches && !row.accountDeletedAt && hasRecoverableLearningRows(row.userId, row.resetId),
  ]);
  return { ...row, subscriptions, canRestore };
}

export async function declineLearningRecovery(resetId, actorId, reason) {
  await ensureResetSchema();
  const source = await getDataSource('auth');
  const result = await source.query(`UPDATE learning_recovery_referrals q JOIN learning_data_resets r ON r.id = q.reset_id
    SET q.declined_at = UTC_TIMESTAMP(3), q.declined_by = ?, q.decline_reason = ?
    WHERE r.id = ? AND ${reviewOpen}`, [actorId, reason, resetId]);
  if (!result.affectedRows) throw failure('This referral is no longer open for a decision.');
}
