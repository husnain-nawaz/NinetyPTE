import { getDataSource } from '../../config/database.js';
import { getRecoverySubscriptionHistory } from '../auth/userDirectoryData.js';
import { ensureSupportTables } from '../support/supportAccess.js';
import { ensureResetSchema, hasRecoverableLearningRows } from './learningDataReset.js';
import { getPaidLearningRetention } from './paidLearningRetention.js';
import { recordRecoveryDecision } from './learningRecoveryDecisions.js';

const failure = (message, statusCode = 409) => Object.assign(new Error(message), { statusCode });
const displayOwner = "IF(r.status = 'restored', COALESCE(r.replacement_user_id, r.user_id), r.user_id)";
const queueFrom = `FROM learning_recovery_referrals q
  JOIN learning_data_resets r ON r.id = q.reset_id
  LEFT JOIN users u ON u.id = ${displayOwner}`;
const queueFields = `r.id AS resetId, ${displayOwner} AS userId, r.replacement_user_id AS replacementUserId, r.kind, r.status AS resetStatus, r.requested_at AS resetAt,
  r.purge_at AS deadline, r.restored_at AS restoredAt, r.purged_at AS purgedAt, r.recovery_reference AS recoveryReference,
  COALESCE(u.name, 'Purged profile') AS name, COALESCE(r.recovery_email, u.email) AS email,
  q.case_id AS caseId, q.reason, q.referred_at AS referredAt,
  q.declined_at AS declinedAt, q.decline_reason AS declineReason`;
const active = `q.declined_at IS NULL AND (r.status = 'restoring' OR
  (r.status = 'pending' AND r.purge_at > UTC_TIMESTAMP(3)))`;
const queueViews = {
  active: { where: active, date: 'r.purge_at', defaultSort: 'oldest' },
  restored: { where: "r.status = 'restored'", date: 'r.restored_at', defaultSort: 'newest' },
  closed: { where: `r.status <> 'restored' AND NOT (${active})`, date: 'COALESCE(q.declined_at, r.purge_at)', defaultSort: 'newest' },
};
const reviewOpen = `r.status = 'pending' AND r.purge_at > UTC_TIMESTAMP(3) AND q.declined_at IS NULL`;
const accountMatches = "IF(r.kind = 'profile', u.account_deleted_at = r.requested_at, u.account_deleted_at IS NULL)";
const caseMatches = `c.id IS NOT NULL AND c.retention_state = 'active' AND c.customer_email = COALESCE(r.recovery_email, u.email)
  AND NULLIF(TRIM(c.reference), '') IS NOT NULL AND c.updated_at >= r.requested_at`;
const dueSoon = `(${reviewOpen}) AND r.purge_at <= UTC_TIMESTAMP(3) + INTERVAL 1 DAY`;
const countViews = { ...queueViews, soon: { where: dueSoon, date: queueViews.active.date } };
const format = row => ({ ...row, resetId: String(row.resetId) });
const caseResetFrom = `FROM support_cases c JOIN users u ON u.email = c.customer_email
  JOIN learning_data_resets r ON ((r.active_user_id = u.id AND u.account_deleted_at IS NULL)
    OR (r.active_profile_user_id = u.id AND u.account_deleted_at = r.requested_at)
    OR (r.replacement_user_id = u.id AND u.account_deleted_at IS NULL AND r.recovery_email = u.email
      AND r.active_profile_user_id IS NOT NULL))`;
const eligibleCase = `c.id = ? AND c.retention_state = 'active' AND NULLIF(TRIM(c.reference), '') IS NOT NULL
  AND c.updated_at >= r.requested_at AND r.purge_at > UTC_TIMESTAMP(3)`;

export async function referLearningRecovery(manager, caseId, agentId, reason, expectedKind) {
  const [linked] = await manager.query('SELECT reset_id FROM learning_recovery_referrals WHERE case_id = ? LIMIT 1', [caseId]);
  if (linked) throw failure('This Support case already has a recovery referral.');
  const [reset] = await manager.query(`SELECT r.id AS id, r.user_id AS userId, r.kind, q.reset_id AS existing
    ${caseResetFrom} LEFT JOIN learning_recovery_referrals q ON q.reset_id = r.id
    WHERE ${eligibleCase} AND r.status = 'pending' AND (? IS NULL OR r.kind = ?)
    ORDER BY r.requested_at DESC, r.id DESC LIMIT 1`, [caseId, expectedKind || null, expectedKind || null]);
  if (!reset) {
    throw failure('Use an active Tawk case with the student’s account email and conversation reference. The account must have a reset within the recovery window.');
  }
  if (expectedKind && reset.kind !== expectedKind) throw failure('The recovery type does not match the student’s current request.');
  if (reset.existing) throw failure('This reset already has a recovery referral.');
  if (reset.kind === 'learning' && !await hasRecoverableLearningRows(reset.userId, String(reset.id))) {
    throw failure('No learning records remain within retention for this reset.');
  }
  try {
    const result = await manager.query(`INSERT INTO learning_recovery_referrals
        (reset_id, case_id, reason, referred_by, referred_at)
      SELECT r.id, c.id, ?, ?, UTC_TIMESTAMP(3) ${caseResetFrom}
      WHERE ${eligibleCase} AND r.id = ? AND r.status = 'pending'`, [reason, agentId, caseId, reset.id]);
    if (!result.affectedRows) throw failure('This reset is no longer eligible for a recovery referral.');
    return reset.kind;
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw failure('This reset already has a recovery referral.');
    throw error;
  }
}

export async function getCaseRecoveryReferral(caseId) {
  await ensureResetSchema();
  const source = await getDataSource('auth');
  const [linked] = await source.query(`SELECT CAST(r.id AS CHAR) AS resetId, r.kind,
    CASE WHEN r.status = 'restored' THEN 'restored'
      WHEN r.status IN ('purging', 'purged') OR (r.status <> 'restoring' AND r.purge_at <= UTC_TIMESTAMP(3)) THEN 'expired'
      WHEN q.declined_at IS NOT NULL THEN 'declined' ELSE 'queued' END AS status
    FROM learning_recovery_referrals q JOIN learning_data_resets r ON r.id = q.reset_id
    WHERE q.case_id = ? ORDER BY q.referred_at DESC, r.id DESC LIMIT 1`, [caseId]);
  if (linked) return linked;
  const [recovery] = await source.query(`SELECT r.kind, 'eligible' AS status
    ${caseResetFrom}
    LEFT JOIN learning_recovery_referrals q ON q.reset_id = r.id
    WHERE ${eligibleCase} AND r.status = 'pending' AND q.reset_id IS NULL
    ORDER BY r.requested_at DESC, r.id DESC LIMIT 1`, [caseId]);
  return recovery ?? null;
}

function readRecoveryDate(value) {
  if (value === undefined || value === '') return null;
  if (typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) {
    const day = new Date(`${value}T00:00:00Z`);
    if (Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value) return day;
  }
  throw failure('Choose a valid recovery date.', 400);
}

function recoveryDateRange(dateFrom, dateThrough) {
  const from = readRecoveryDate(dateFrom);
  const through = readRecoveryDate(dateThrough);
  if (from && through && from > through) throw failure('Choose an end date on or after the start date.', 400);
  through?.setUTCHours(23, 59, 59, 999);
  return { from, through };
}

function addRecoverySearch(conditions, args, search) {
  if (!search) return;
  const numeric = /^#?\d{1,20}$/.test(search);
  conditions.push(`(LOCATE(?, u.name) > 0 OR LOCATE(?, COALESCE(r.recovery_email, u.email)) > 0${numeric ? ' OR u.id = ? OR q.case_id = ? OR r.id = ?' : ''})`);
  args.push(search, search);
  if (numeric) args.push(...Array(3).fill(search.replace(/^#/, '')));
}

export async function listLearningRecoveryQueue(view, requestedPage, pageSize, {
  search = '', soon = false, kind = 'learning', sort, dateFrom, dateThrough,
} = {}) {
  if (!Object.hasOwn(queueViews, view)) throw failure('Choose a recovery queue view.', 400);
  if (!['profile', 'learning'].includes(kind)) throw failure('Choose a recovery type.', 400);
  if (sort !== undefined && !['newest', 'oldest'].includes(sort)) throw failure('Choose a valid sort order.', 400);
  const { from, through } = recoveryDateRange(dateFrom, dateThrough);
  const bounds = [from, through].filter(Boolean);
  const dated = ({ where, date }) => [
    `(${where})`, ...(from ? [`${date} >= ?`] : []), ...(through ? [`${date} <= ?`] : []),
  ].join(' AND ');

  await ensureResetSchema();
  const source = await getDataSource('auth');
  const conditions = ['r.kind = ?'];
  const args = [kind];
  addRecoverySearch(conditions, args, search);
  const filters = conditions.join(' AND ');
  const counters = Object.entries(countViews);
  const [counts] = await source.query(`SELECT ${counters.map(([key, config]) => `SUM(${dated(config)}) AS ${key}`).join(', ')}
    ${queueFrom} WHERE ${filters}`, [...counters.flatMap(() => bounds), ...args]);
  const totals = Object.fromEntries(Object.entries(counts).map(([key, count]) => [key, Number(count)]));
  const scope = view === 'active' && soon ? 'soon' : view;
  const total = totals[scope];
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const date = countViews[scope].date;
  const direction = (sort ?? queueViews[view].defaultSort) === 'oldest' ? 'ASC' : 'DESC';
  const rows = total ? await source.query(`SELECT ${queueFields}, ${date} AS queueDate ${queueFrom}
    WHERE ${filters} AND ${dated(countViews[scope])}
    ORDER BY ${date} ${direction}, r.id ${direction} LIMIT ? OFFSET ?`, [...args, ...bounds, pageSize, (page - 1) * pageSize]) : [];
  return { items: rows.map(format), totals, total, totalPages, page, pageSize };
}

export async function listRecoveryUsers(requestedPage, pageSize, {
  search, kind = 'all', sort = 'newest', dateFrom, dateThrough,
} = {}) {
  if (!['all', 'profile', 'learning'].includes(kind)) throw failure('Choose a recovery action.', 400);
  if (!['newest', 'oldest'].includes(sort)) throw failure('Choose a valid sort order.', 400);
  const { from, through } = recoveryDateRange(dateFrom, dateThrough);
  const conditions = ['r.user_id > 0'];
  const args = [];
  if (kind !== 'all') {
    conditions.push('r.kind = ?');
    args.push(kind);
  }
  if (from) {
    conditions.push('r.requested_at >= ?');
    args.push(from);
  }
  if (through) {
    conditions.push('r.requested_at <= ?');
    args.push(through);
  }
  addRecoverySearch(conditions, args, search);
  const scope = `FROM learning_data_resets r JOIN users u ON u.id = ${displayOwner}
    LEFT JOIN learning_recovery_referrals q ON q.reset_id = r.id WHERE ${conditions.join(' AND ')}`;

  await ensureResetSchema();
  const source = await getDataSource('auth');
  const [count] = await source.query(`SELECT COUNT(*) AS total ${scope}`, args);
  const total = Number(count.total);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const direction = sort === 'oldest' ? 'ASC' : 'DESC';
  const rows = total ? await source.query(`SELECT r.id AS resetId, ${displayOwner} AS userId, u.name, COALESCE(r.recovery_email, u.email) AS email, r.kind,
    r.status AS resetStatus, r.requested_at AS resetAt, r.purge_at AS deadline,
    q.case_id AS caseId, q.declined_at AS declinedAt ${scope}
    ORDER BY r.requested_at ${direction}, r.id ${direction} LIMIT ? OFFSET ?`, [...args, pageSize, (page - 1) * pageSize]) : [];
  return { items: rows.map(format), total, totalPages, page, pageSize };
}

export async function readLearningRecoveryReferral(resetId) {
  await Promise.all([ensureResetSchema(), ensureSupportTables()]);
  const source = await getDataSource('auth');
  const [row] = await source.query(`SELECT ${queueFields}, u.created_at AS accountCreatedAt, u.account_deleted_at AS accountDeletedAt,
    u.email_verified AS emailVerified, CONCAT_WS(' ', u.phone_code, u.phone) AS phone,
    u.last_login_at AS lastLoginAt,
    (u.student_restricted AND (u.student_restricted_until IS NULL OR u.student_restricted_until > UTC_TIMESTAMP())) AS studentRestricted,
    u.student_restricted_until AS studentRestrictedUntil,
    IF(c.customer_email = COALESCE(r.recovery_email, u.email), c.title, NULL) AS caseTitle,
    IF(c.customer_email = COALESCE(r.recovery_email, u.email), c.description, NULL) AS caseSummary,
    IF(c.customer_email = COALESCE(r.recovery_email, u.email), c.resolution, NULL) AS caseResolution,
    IF(c.customer_email = COALESCE(r.recovery_email, u.email), c.created_at, NULL) AS caseCreatedAt,
    IF(c.customer_email = COALESCE(r.recovery_email, u.email), c.resolved_on, NULL) AS caseResolvedOn,
    IF(c.customer_email = COALESCE(r.recovery_email, u.email), creator.name, NULL) AS caseCreatedBy,
    IF(c.customer_email = COALESCE(r.recovery_email, u.email), resolver.name, NULL) AS caseResolvedBy,
    IF(c.customer_email = COALESCE(r.recovery_email, u.email), c.reference, NULL) AS tawkReference,
    c.customer_email AS caseEmail, c.status AS caseStatus, c.retention_state AS caseRetentionState, c.version AS caseVersion,
    agent.name AS referredBy, restorer.name AS restoredBy, decliner.name AS declinedBy,
    (${reviewOpen}) AS canReview,
    (${accountMatches}) AS accountEligible,
    (${caseMatches}) AS caseMatches
    ${queueFrom}
    LEFT JOIN support_cases c ON c.id = q.case_id
    LEFT JOIN users creator ON creator.id = c.created_by
    LEFT JOIN users resolver ON resolver.id = c.resolved_by
    LEFT JOIN users agent ON agent.id = q.referred_by
    LEFT JOIN users restorer ON restorer.id = r.restored_by
    LEFT JOIN users decliner ON decliner.id = q.declined_by
    WHERE r.id = ?`, [resetId]);
  if (!row) throw failure('Recovery referral not found.', 404);
  return format({ ...row, canReview: Boolean(Number(row.canReview)), accountEligible: Boolean(row.userId && Number(row.accountEligible)),
    caseMatches: Boolean(Number(row.caseMatches)) });
}

export async function getLearningRecoveryDetails(resetId, subscriptionPage) {
  const row = await readLearningRecoveryReferral(resetId);
  if (!row.userId) return { ...row, subscriptions: null, retainUntil: null, canRestore: false };
  const [subscriptionResult, retentionResult] = await Promise.allSettled([
    getRecoverySubscriptionHistory(row.userId, subscriptionPage, row.replacementUserId),
    getRecoveryRetention(row.userId, row.replacementUserId),
  ]);
  const subscriptions = subscriptionResult.status === 'fulfilled' ? subscriptionResult.value : null;
  const retainUntil = retentionResult.status === 'fulfilled' ? retentionResult.value : null;
  let eligibilityUnavailable = retentionResult.status === 'rejected';
  let canRestore = false;
  if (row.canReview && row.caseMatches && row.accountEligible && !eligibilityUnavailable) {
    try {
      canRestore = row.kind === 'profile' || await hasRecoverableLearningRows(row.userId, row.resetId, retainUntil);
    } catch (error) {
      console.error('[Recovery eligibility]', resetId, error.code || error.message);
      eligibilityUnavailable = true;
    }
  }
  return { ...row, subscriptions, retainUntil, canRestore, eligibilityUnavailable };
}

async function getRecoveryRetention(userId, replacementUserId) {
  const holds = await Promise.all([...new Set([userId, replacementUserId].filter(Boolean))].map(getPaidLearningRetention));
  return holds.filter(Boolean).sort().at(-1) ?? null;
}

export async function getRecoveryArchiveScope(resetId) {
  const referral = await readLearningRecoveryReferral(resetId);
  if (!referral.canReview || !referral.accountEligible || !referral.caseMatches) {
    throw failure('This reset archive is no longer available for review.', 404);
  }
  const retainUntil = await getRecoveryRetention(referral.userId, referral.replacementUserId);
  return { account: { id: referral.userId }, recovery: { resetId, retainUntil: retainUntil ? new Date(retainUntil) : null } };
}

export async function getRecoveryCaseActivity(resetId, before) {
  await Promise.all([ensureResetSchema(), ensureSupportTables()]);
  const source = await getDataSource('auth');
  const items = await source.query(`SELECT e.id, e.kind, e.body, e.created_at AS createdAt, e.author_id AS authorId, author.name AS authorName
    ${queueFrom}
    JOIN support_cases c ON c.id = q.case_id AND c.customer_email = COALESCE(r.recovery_email, u.email)
    JOIN support_case_events e ON e.case_id = c.id
    LEFT JOIN users author ON author.id = e.author_id
    WHERE r.id = ?${before ? ' AND e.id < ?' : ''} ORDER BY e.id DESC LIMIT 26`, before ? [resetId, before] : [resetId]);
  const nextBefore = items.length > 25 ? items[24].id : null;
  return { items: items.slice(0, 25), nextBefore };
}

export async function getRecoveryDecisions(resetId, page) {
  const referral = await readLearningRecoveryReferral(resetId);
  const pageSize = 10;
  if (!referral.userId) return { items: [], total: 0, totalPages: 1, page: 1, pageSize };
  const source = await getDataSource('auth');
  const [count] = await source.query('SELECT COUNT(*) AS total FROM learning_recovery_decisions WHERE reset_id = ?', [resetId]);
  const total = Number(count.total);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, totalPages);
  const items = total ? await source.query(`SELECT CAST(d.id AS CHAR) AS id, d.action, d.reason,
    d.actor_id AS actorId, actor.name AS actorName, d.created_at AS createdAt
    FROM learning_recovery_decisions d LEFT JOIN users actor ON actor.id = d.actor_id
    JOIN learning_data_resets r ON r.id = d.reset_id AND r.user_id > 0
    WHERE d.reset_id = ? ORDER BY d.id DESC LIMIT ? OFFSET ?`, [resetId, pageSize, (current - 1) * pageSize]) : [];
  return { items, total, totalPages, page: current, pageSize };
}

export async function getRecoveryResetHistory(resetId, page) {
  const referral = await readLearningRecoveryReferral(resetId);
  const source = await getDataSource('auth');
  const pageSize = 10;
  if (!referral.userId) return { items: [referral], total: 1, totalPages: 1, page: 1, pageSize };
  const ids = [referral.userId, referral.replacementUserId || referral.userId];
  const [count] = await source.query('SELECT COUNT(*) AS total FROM learning_data_resets WHERE user_id IN (?, ?) OR replacement_user_id = ?', [...ids, ids[1]]);
  const total = Number(count.total);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, totalPages);
  const items = await source.query(`SELECT r.id AS resetId, r.kind, r.status AS resetStatus, r.requested_at AS resetAt,
    r.purge_at AS deadline, r.purged_at AS purgedAt, r.restored_at AS restoredAt, r.recovery_reference AS recoveryReference,
    q.case_id AS caseId, q.referred_at AS referredAt, q.reason, agent.name AS referredBy,
    q.declined_at AS declinedAt, q.decline_reason AS declineReason, decliner.name AS declinedBy, restorer.name AS restoredBy
    FROM learning_data_resets r
    LEFT JOIN learning_recovery_referrals q ON q.reset_id = r.id
    LEFT JOIN users agent ON agent.id = q.referred_by
    LEFT JOIN users decliner ON decliner.id = q.declined_by
    LEFT JOIN users restorer ON restorer.id = r.restored_by
    WHERE r.user_id IN (?, ?) OR r.replacement_user_id = ?
    ORDER BY r.requested_at DESC, r.id DESC LIMIT ? OFFSET ?`, [...ids, ids[1], pageSize, (current - 1) * pageSize]);
  return { items: items.map(format), total, totalPages, page: current, pageSize };
}

export async function declineLearningRecovery(resetId, actorId, reason) {
  await ensureResetSchema();
  const source = await getDataSource('auth');
  await source.transaction(async manager => {
    const result = await manager.query(`UPDATE learning_recovery_referrals q JOIN learning_data_resets r ON r.id = q.reset_id
      SET q.declined_at = UTC_TIMESTAMP(3), q.declined_by = ?, q.decline_reason = ?
      WHERE r.id = ? AND ${reviewOpen}`, [actorId, reason, resetId]);
    if (!result.affectedRows) throw failure('This referral is no longer open for a decision.');
    await recordRecoveryDecision(manager, resetId, actorId, 'declined', reason);
  });
}

export async function reopenLearningRecovery(resetId, actorId, reason) {
  await Promise.all([ensureResetSchema(), ensureSupportTables()]);
  const source = await getDataSource('auth');
  await source.transaction(async manager => {
    const [declined] = await manager.query(`SELECT q.declined_by, q.declined_at, q.decline_reason
      ${queueFrom} JOIN support_cases c ON c.id = q.case_id
      WHERE r.id = ? AND r.status = 'pending' AND r.purge_at > UTC_TIMESTAMP(3)
        AND q.declined_at IS NOT NULL AND ${accountMatches} AND ${caseMatches} FOR UPDATE`, [resetId]);
    if (!declined) throw failure('This referral cannot be reopened. Verify the case and the original recovery deadline.');
    if (declined.declined_by) {
      await manager.query(`INSERT INTO learning_recovery_decisions (reset_id, actor_id, action, reason, created_at)
        SELECT ?, ?, 'declined', ?, ? WHERE NOT EXISTS
          (SELECT 1 FROM learning_recovery_decisions WHERE reset_id = ? AND action = 'declined')`,
      [resetId, declined.declined_by, declined.decline_reason || 'Previously declined.', declined.declined_at, resetId]);
    }
    await manager.query(`UPDATE learning_recovery_referrals SET declined_by = NULL, declined_at = NULL, decline_reason = NULL
      WHERE reset_id = ?`, [resetId]);
    await recordRecoveryDecision(manager, resetId, actorId, 'reopened', reason);
  });
}
