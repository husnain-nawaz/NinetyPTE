import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { ensureSupportTables } from '../support/supportAccess.js';

const batchSize = 200;
const ownedRecords = {
  billing: ['mock_pack_unlocks', 'mock_vouchers', 'voucher_notifications', 'exam_voucher_orders', 'payment_transactions', 'user_subscriptions',
    'payment_confirmations', 'referral_rewards', 'billing_account_locks'],
  cms: ['job_application_updates', 'job_application_recycle_bin', 'job_applications'],
  notify: ['user_notifications', 'support_tickets'],
  promo: ['system_discount_offers', 'discount_redemptions', 'referral_profiles'],
};
const prepared = new Map();

async function sourceFor(domain, tables) {
  if (!prepared.has(domain)) {
    prepared.set(domain, ensureTables(domain, tables).catch(error => {
      prepared.delete(domain);
      throw error;
    }));
  }
  await prepared.get(domain);
  return getDataSource(domain);
}

function profileHistoryScope(job, restoredOwners) {
  const owners = [job.user_id, ...restoredOwners];
  return {
    sql: `(r.user_id IN (${owners.map(() => '?').join(', ')}) OR (r.replacement_user_id = ? AND r.status = 'restored'))`,
    args: [...owners, job.user_id],
  };
}

async function retireRecoveryHistory(connection, job, history, pendingCaseIds) {
  const [archive] = await connection.query('SELECT replacement_user_id FROM learning_data_resets WHERE id = ? FOR UPDATE', [job.id]);
  const replacement = archive.replacement_user_id;
  const keepCase = pendingCaseIds.length ? `IF(q.case_id IN (${pendingCaseIds.map(() => '?').join(', ')}), q.case_id, 0)` : '0';
  const clearReferral = `q.case_id = ${keepCase}, q.reason = '', q.referred_by = 0, q.decline_reason = NULL, q.declined_by = NULL`;

  if (replacement) {
    // Keep the action dates for the surviving login and clear details from the deleted profile.
    await connection.query(`UPDATE learning_recovery_decisions d JOIN learning_data_resets r ON r.id = d.reset_id
      SET d.reason = '', d.actor_id = 0 WHERE ${history.sql}`, history.args);
    await connection.query(`UPDATE learning_recovery_referrals q JOIN learning_data_resets r ON r.id = q.reset_id
      SET ${clearReferral} WHERE ${history.sql}`, [...pendingCaseIds, ...history.args]);
    await connection.query(`UPDATE learning_data_resets r SET r.user_id = 0, r.active_user_id = NULL, r.active_profile_user_id = NULL,
      r.status = IF(r.status = 'restored', 'restored', 'purged'), r.purged_at = COALESCE(r.purged_at, UTC_TIMESTAMP(3)),
      r.recovery_reference = NULL, r.recovery_email = NULL, r.requested_by_name = NULL, r.restored_by = NULL, r.replacement_user_id = ?
      WHERE ${history.sql}`, [replacement, ...history.args]);
  } else {
    await connection.query(`DELETE r FROM learning_data_resets r WHERE ${history.sql} AND r.id <> ?`, [...history.args, job.id]);
    await connection.query('DELETE FROM learning_recovery_decisions WHERE reset_id = ?', [job.id]);
    await connection.query(`UPDATE learning_recovery_referrals q SET ${clearReferral} WHERE q.reset_id = ?`, [...pendingCaseIds, job.id]);
    await connection.query(`UPDATE learning_data_resets SET user_id = 0, active_profile_user_id = NULL,
      status = 'purged', purged_at = UTC_TIMESTAMP(3), recovery_reference = NULL,
      recovery_email = NULL, requested_by_name = NULL, replacement_user_id = NULL WHERE id = ? AND kind = 'profile'`, [job.id]);
  }
}

async function purgeProfileSupportCases(connection, job, emailScope, history) {
  const caseScope = `c.customer_email = ?${job.recovery_email
    ? ' AND (c.created_at < ? OR c.id IN (SELECT case_id FROM learning_recovery_referrals WHERE reset_id = ?))' : ''}
    AND NOT EXISTS (SELECT 1 FROM learning_recovery_referrals q JOIN learning_data_resets r ON r.id = q.reset_id
      WHERE q.case_id = c.id AND NOT ${history.sql})`;
  const args = [...emailScope, ...(job.recovery_email ? [job.id] : []), ...history.args];
  const followUps = await connection.query(`SELECT c.id FROM support_cases c
    JOIN learning_recovery_referrals linked ON linked.case_id = c.id
    WHERE ${caseScope} AND c.retention_state = 'active' AND c.status IN ('open', 'in_progress')
      AND (? IS NOT NULL OR linked.reset_id = ?) FOR UPDATE`, [...args, job.replacement_user_id, job.id]);
  const keep = [...new Set(followUps.map(row => row.id))];
  await connection.query(`DELETE e FROM support_case_events e JOIN support_cases c ON c.id = e.case_id WHERE ${caseScope}`, args);
  const keepPlaceholders = keep.map(() => '?').join(', ');
  await connection.query(`DELETE c FROM support_cases c WHERE ${caseScope}${keep.length ? ` AND c.id NOT IN (${keepPlaceholders})` : ''}`,
    [...args, ...keep]);
  if (keep.length) {
    // The assigned agent can close the handoff after the archived profile's private data is erased.
    await connection.query(`UPDATE support_cases SET title = 'Recovery follow-up', customer_name = 'Deleted profile',
      customer_email = NULL, customer_phone = NULL, reference = NULL, resolution = NULL, trash_reason = NULL,
      description = 'Profile data was permanently deleted. Complete the recovery follow-up in Support.',
      version = version + 1, updated_at = UTC_TIMESTAMP(3) WHERE id IN (${keepPlaceholders})`, keep);
  }
  return keep;
}

export async function purgeProfileAccount(connection, job, restoredOwners) {
  const [account] = await connection.query(`SELECT email FROM users
    WHERE id = ? AND role = 'student' AND account_deleted_at = ?`, [job.user_id, job.requested_at]);
  if (!account) throw new Error('The profile is no longer marked for this deletion.');
  const email = job.recovery_email || account.email;
  const archivedEmailWindow = job.recovery_email ? " AND created_at < DATE_FORMAT(?, '%Y-%m-%d %H:%i:%s')" : '';
  const emailScope = [email, ...(job.recovery_email ? [job.requested_at] : [])];

  const { purgeProfileResumes } = await import('../jobs/jobResumes.js');
  let more = await purgeProfileResumes(job.user_id, batchSize);
  for (const [domain, tables] of Object.entries(ownedRecords)) {
    const additional = domain === 'notify' ? ['contact_messages'] : domain === 'promo' ? ['referral_events'] : [];
    const source = await sourceFor(domain, [...tables, ...additional]);
    for (const table of tables) {
      const result = await source.query(`DELETE FROM ${table} WHERE user_id = ? LIMIT ?`, [job.user_id, batchSize]);
      more ||= result.affectedRows >= batchSize;
    }
    if (domain === 'billing') {
      const detached = await source.query('UPDATE referral_rewards SET referred_user_id = NULL WHERE referred_user_id = ? LIMIT ?', [job.user_id, batchSize]);
      more ||= detached.affectedRows >= batchSize;
    }
    if (domain === 'notify') {
      const result = await source.query(`DELETE FROM contact_messages WHERE email = ?${archivedEmailWindow} LIMIT ?`, [...emailScope, batchSize]);
      more ||= result.affectedRows >= batchSize;
    }
    if (domain === 'promo') {
      const removed = await source.query('DELETE FROM referral_events WHERE referrer_user_id = ? LIMIT ?', [job.user_id, batchSize]);
      const detached = await source.query('UPDATE referral_events SET referred_user_id = 0 WHERE referred_user_id = ? LIMIT ?', [job.user_id, batchSize]);
      more ||= removed.affectedRows >= batchSize || detached.affectedRows >= batchSize;
    }
  }
  const logs = await sourceFor('logs', ['admin_audit_logs', 'auth_security_logs']);
  const signIns = await logs.query(`DELETE FROM auth_security_logs WHERE email = ?${archivedEmailWindow} LIMIT ?`, [...emailScope, batchSize]);
  const audit = await logs.query("DELETE FROM admin_audit_logs WHERE target_type = 'users' AND target_key = ? LIMIT ?",
    [String(job.user_id), batchSize]);
  if (more || signIns.affectedRows >= batchSize || audit.affectedRows >= batchSize) return true;

  await ensureSupportTables();
  await connection.startTransaction();
  try {
    const history = profileHistoryScope(job, restoredOwners);
    const pendingCaseIds = await purgeProfileSupportCases(connection, job, emailScope, history);
    await connection.query('DELETE FROM user_moderation_events WHERE user_id = ?', [job.user_id]);
    await connection.query(`UPDATE users owner JOIN users signup ON signup.referrer_user_id = owner.id
      SET owner.referral_first_used_at = signup.created_at WHERE signup.id = ? AND owner.referral_first_used_at IS NULL`, [job.user_id]);
    await connection.query('UPDATE users SET referrer_user_id = NULL, signup_referral_code = NULL WHERE referrer_user_id = ?', [job.user_id]);
    await retireRecoveryHistory(connection, job, history, pendingCaseIds);
    const deleted = await connection.query("DELETE FROM users WHERE id = ? AND role = 'student' AND account_deleted_at = ?",
      [job.user_id, job.requested_at]);
    if (!deleted.affectedRows) throw new Error('The profile deletion state changed.');
    await connection.commitTransaction();
  } catch (error) {
    await connection.rollbackTransaction();
    throw error;
  }
  return false;
}
