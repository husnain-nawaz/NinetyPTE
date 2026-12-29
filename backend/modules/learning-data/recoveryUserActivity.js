import { getDataSource } from '../../config/database.js';
import { accountKeyFromNumber, accountNumberFor } from '../../shared/accountNumber.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { ensureSupportTables } from '../support/supportAccess.js';
import { ensureResetSchema } from './learningDataAccess.js';
import { recoveryDateRange } from './learningRecoveryQueue.js';

const failure = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const accountEmail = 'COALESCE(r.recovery_email, rotation.recovery_email, login.email)';
const activityScope = `
  LEFT JOIN users owner ON owner.id = IF(r.status = 'restored' OR r.user_id = 0,
    COALESCE(r.replacement_user_id, r.user_id), r.user_id)
  LEFT JOIN learning_data_resets rotation ON rotation.user_id = owner.id AND rotation.kind = 'profile'
    AND rotation.replacement_user_id IS NOT NULL
  LEFT JOIN users login ON login.id = COALESCE(rotation.replacement_user_id, r.replacement_user_id, owner.id)
  LEFT JOIN learning_recovery_referrals q ON q.reset_id = r.id`;
const knownEmail = `${accountEmail} IS NOT NULL AND ${accountEmail} NOT LIKE 'retired-%@profile-reset.invalid'`;
const recoveryAccountKey = 'COALESCE(login.account_number_key, login.id, owner.account_number_key, owner.id)';
const accountFields = `COALESCE(NULLIF(r.user_id, 0), login.id) AS userId, login.id AS currentUserId,
  COALESCE(owner.name, login.name) AS name, ${accountEmail} AS email, ${recoveryAccountKey} AS accountNumberKey`;
const accountResult = ({ accountNumberKey, ...row }) => ({ ...row, accountNumber: accountNumberFor({ accountNumberKey }),
  userId: Number(row.userId) || null, currentUserId: Number(row.currentUserId) || null });

export async function listRecoveryUsers(requestedPage, pageSize, {
  search = '', kind = 'all', sort = 'newest', dateFrom, dateThrough,
} = {}) {
  if (!['all', 'profile', 'learning'].includes(kind)) throw failure('Choose a recovery action.', 400);
  if (!['newest', 'oldest'].includes(sort)) throw failure('Choose a valid sort order.', 400);
  const { from, through } = recoveryDateRange(dateFrom, dateThrough);
  const numeric = /^#?\d{1,20}$/.test(search);
  const accountKey = accountKeyFromNumber(search);
  const searchArgs = accountKey ? [accountKey] : search ? [search, search, search] : [];
  if (!accountKey && numeric) searchArgs.push(...Array(4).fill(search.replace(/^#/, '')));
  const match = accountKey ? `MAX(${recoveryAccountKey} = ?) OVER (PARTITION BY ${accountEmail})` : search ? `MAX(LOCATE(?, ${accountEmail}) > 0 OR COALESCE(LOCATE(?, owner.name), 0) > 0
    OR COALESCE(LOCATE(?, login.name), 0) > 0${numeric ? ` OR r.user_id = CAST(? AS UNSIGNED)
      OR r.replacement_user_id = CAST(? AS UNSIGNED) OR (r.user_id > 0 AND q.case_id = CAST(? AS UNSIGNED)) OR r.id = CAST(? AS UNSIGNED)` : ''})
    OVER (PARTITION BY ${accountEmail})` : '1';
  const cte = `WITH ranked AS (
    SELECT r.id AS resetId, ${accountFields}, r.kind, r.status AS resetStatus, r.requested_at AS resetAt,
      r.purge_at AS deadline, r.restored_at AS restoredAt, IF(r.user_id > 0, q.case_id, 0) AS caseId, q.declined_at AS declinedAt,
      ${match} AS matchesSearch,
      ROW_NUMBER() OVER (PARTITION BY ${accountEmail} ORDER BY r.requested_at DESC, r.id DESC) AS recency
    FROM learning_data_resets r ${activityScope} WHERE ${knownEmail}
  )`;
  const filters = ['recency = 1', 'matchesSearch = 1'];
  const args = [...searchArgs];
  if (kind !== 'all') { filters.push('kind = ?'); args.push(kind); }
  if (from) { filters.push('resetAt >= ?'); args.push(from); }
  if (through) { filters.push('resetAt <= ?'); args.push(through); }
  const scope = `FROM ranked WHERE ${filters.join(' AND ')}`;
  const direction = sort === 'oldest' ? 'ASC' : 'DESC';

  await ensureResetSchema();
  const source = await getDataSource('auth');
  return source.transaction('REPEATABLE READ', async manager => {
    const [count] = await manager.query(`${cte} SELECT COUNT(*) AS total ${scope}`, args);
    const total = Number(count.total);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const items = total ? await manager.query(`${cte}
      SELECT CAST(resetId AS CHAR) AS resetId, userId, currentUserId, name, email, accountNumberKey, kind, resetStatus, resetAt,
        deadline, restoredAt, caseId, declinedAt ${scope}
      ORDER BY resetAt ${direction}, ranked.resetId ${direction} LIMIT ? OFFSET ?`, [...args, pageSize, (page - 1) * pageSize]) : [];
    return { items: items.map(row => ({ ...accountResult(row), caseId: row.caseId == null ? null : Number(row.caseId) })),
      total, totalPages, page, pageSize };
  });
}

const userActivity = `WITH matching_logins AS (
    SELECT id FROM users WHERE email = ?
    UNION SELECT active_profile_user_id FROM learning_data_resets
      WHERE recovery_email = ? AND active_profile_user_id IS NOT NULL
  ), account_ids AS (
    SELECT id FROM matching_logins
    UNION SELECT r.user_id FROM matching_logins login JOIN learning_data_resets r ON r.replacement_user_id = login.id
      WHERE r.kind = 'profile' AND r.user_id > 0
  ), reset_ids AS (
    SELECT r.id FROM account_ids a JOIN learning_data_resets r ON r.user_id = a.id
    UNION SELECT r.id FROM account_ids a JOIN learning_data_resets r ON r.replacement_user_id = a.id
    UNION SELECT id FROM learning_data_resets WHERE recovery_email = ?
  ), activity AS (
    SELECT r.id, r.kind, r.status, ${accountEmail} AS email, NULLIF(r.user_id, 0) AS userId, r.requested_at,
      IF(r.user_id > 0, ${recoveryAccountKey}, NULL) AS accountNumberKey,
      r.purge_at, r.restored_by, r.restored_at, r.purged_at, r.archive_storage, r.purge_storage,
      IF(r.user_id > 0, COALESCE(r.requested_by_name, NULLIF(requester.name, 'Retired profile')), NULL) AS requesterName,
      IF(r.user_id > 0 AND q.case_id > 0, q.case_id, NULL) AS caseId, q.referred_at, q.referred_by, q.reason,
      q.declined_at, q.declined_by, q.decline_reason
    FROM reset_ids ids JOIN learning_data_resets r ON r.id = ids.id ${activityScope}
    LEFT JOIN users requester ON requester.id = r.user_id WHERE ${accountEmail} = ?
  )`;
const timeline = `${userActivity}, events AS (
    SELECT id AS reset_id, 1 AS step, 0 AS event_id, 'requested' AS event_type, requested_at AS event_at,
      userId AS actor_id, NULL AS reason FROM activity
    UNION ALL SELECT id, 2, 0, 'referred', referred_at, NULLIF(referred_by, 0), NULLIF(reason, '') FROM activity WHERE referred_at IS NOT NULL
    UNION ALL SELECT a.id, 3, d.id, d.action, d.created_at, NULLIF(d.actor_id, 0), NULLIF(d.reason, '')
      FROM activity a JOIN learning_recovery_decisions d ON d.reset_id = a.id
    UNION ALL SELECT a.id, 3, 0, 'declined', a.declined_at, a.declined_by, a.decline_reason
      FROM activity a WHERE a.declined_at IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM learning_recovery_decisions d WHERE d.reset_id = a.id AND d.action = 'declined')
    UNION ALL SELECT a.id, 4, e.id, 'case_activity', e.created_at, e.author_id, e.body
      FROM activity a JOIN support_cases c ON c.id = a.caseId AND c.customer_email = a.email
      JOIN support_case_events e ON e.case_id = c.id AND e.kind = 'activity' AND e.created_at >= a.referred_at
      WHERE e.body NOT LIKE '%referred for recovery review.%'
    UNION ALL SELECT id, 5, 0, 'restored', restored_at, restored_by, NULL FROM activity WHERE restored_at IS NOT NULL
    UNION ALL SELECT id, 6, 0, 'expired', purge_at, NULL, NULL FROM activity
      WHERE status IN ('pending', 'purging', 'purged') AND purge_at <= UTC_TIMESTAMP(3)
        AND (purged_at IS NULL OR purged_at >= purge_at) AND restored_at IS NULL
    UNION ALL SELECT id, 7, 0, 'purged', purged_at, NULL, NULL FROM activity WHERE purged_at IS NOT NULL
  )`;

async function readUserActivity(resetId, requestedPage, pageSize, events) {
  const source = await getDataSource('auth');
  return source.transaction('REPEATABLE READ', async manager => {
    const [account] = await manager.query(`SELECT ${accountFields}, COALESCE(login.created_at, owner.created_at) AS accountCreatedAt
      FROM learning_data_resets r ${activityScope}
      WHERE r.id = ? AND ${knownEmail}`, [resetId]);
    if (!account) throw failure('This user’s recovery timeline is unavailable.', 404);
    const emailArgs = Array(4).fill(account.email);
    const [count] = await manager.query(events ? `${timeline} SELECT COUNT(*) AS total FROM events`
      : `${userActivity} SELECT COUNT(*) AS total FROM activity`, emailArgs);
    const total = Number(count.total);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const query = events ? `${timeline}
      SELECT CONCAT(e.reset_id, '-', e.step, '-', e.event_id) AS id, CAST(e.reset_id AS CHAR) AS resetId,
        a.kind, a.userId, a.accountNumberKey, a.caseId, a.purge_at AS deadline, e.event_type AS eventType, e.event_at AS eventAt,
        e.actor_id AS actorId, IF(e.step = 1, a.requesterName, staff.name) AS actorName, e.reason,
        IF(e.step = 1, a.accountNumberKey, COALESCE(staff.account_number_key, staff.id)) AS actorAccountKey
      FROM events e JOIN activity a ON a.id = e.reset_id LEFT JOIN users staff ON staff.id = e.actor_id
      ORDER BY e.event_at DESC, e.reset_id DESC, e.step DESC, e.event_id DESC LIMIT ? OFFSET ?` : `${userActivity}
      SELECT CAST(id AS CHAR) AS resetId, kind, status, userId, requesterName, accountNumberKey,
        IF(userId IS NOT NULL, email, NULL) AS requesterEmail, requested_at AS requestedAt, purge_at AS deadline,
        restored_at AS restoredAt, purged_at AS purgedAt, archive_storage AS archiveStorage, purge_storage AS purgeStorage
      FROM activity ORDER BY requested_at DESC, id DESC LIMIT ? OFFSET ?`;
    const items = total ? await manager.query(query, [...emailArgs, pageSize, (page - 1) * pageSize]) : [];
    const rows = items.map(({ accountNumberKey, actorAccountKey, ...item }) => ({
      ...item, accountNumber: accountNumberFor({ accountNumberKey }),
      ...(events ? { actorAccountNumber: accountNumberFor({ accountNumberKey: actorAccountKey }) } : {
        archiveStorage: parseJsonColumn(item.archiveStorage), purgeStorage: parseJsonColumn(item.purgeStorage),
      }),
    }));
    return { account: accountResult(account), items: rows, total, totalPages, page, pageSize };
  });
}

export async function getRecoveryUserDetails(resetId, requestedPage, pageSize) {
  await ensureResetSchema();
  return readUserActivity(resetId, requestedPage, pageSize, false);
}

export async function getRecoveryUserTimeline(resetId, requestedPage, pageSize) {
  await Promise.all([ensureResetSchema(), ensureSupportTables()]);
  return readUserActivity(resetId, requestedPage, pageSize, true);
}
