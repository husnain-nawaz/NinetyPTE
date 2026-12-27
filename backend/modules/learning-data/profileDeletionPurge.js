import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { ensureSupportTables } from '../support/supportAccess.js';

const batchSize = 200;
const ownedRecords = {
  billing: ['mock_pack_unlocks', 'exam_voucher_orders', 'payment_transactions', 'user_subscriptions'],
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

async function retireRecoveryHistory(connection, job, restoredOwners) {
  const [archive] = await connection.query('SELECT replacement_user_id FROM learning_data_resets WHERE id = ? FOR UPDATE', [job.id]);
  const replacement = archive.replacement_user_id;
  const owners = [job.user_id, ...restoredOwners];
  const history = `(r.user_id IN (${owners.map(() => '?').join(', ')}) OR (r.replacement_user_id = ? AND r.status = 'restored'))`;
  const historyArgs = [...owners, job.user_id];

  if (replacement) {
    // Keep the action dates for the surviving login and clear details from the deleted profile.
    await connection.query(`UPDATE learning_recovery_decisions d JOIN learning_data_resets r ON r.id = d.reset_id
      SET d.reason = '', d.actor_id = 0 WHERE ${history}`, historyArgs);
    await connection.query(`UPDATE learning_recovery_referrals q JOIN learning_data_resets r ON r.id = q.reset_id
      SET q.case_id = 0, q.reason = '', q.referred_by = 0, q.decline_reason = NULL, q.declined_by = NULL WHERE ${history}`, historyArgs);
    await connection.query(`UPDATE learning_data_resets r SET r.user_id = 0, r.active_user_id = NULL, r.active_profile_user_id = NULL,
      r.status = IF(r.status = 'restored', 'restored', 'purged'), r.purged_at = COALESCE(r.purged_at, UTC_TIMESTAMP(3)),
      r.recovery_reference = NULL, r.recovery_email = NULL, r.restored_by = NULL, r.replacement_user_id = ?
      WHERE ${history}`, [replacement, ...historyArgs]);
  } else {
    await connection.query(`DELETE r FROM learning_data_resets r WHERE ${history} AND r.id <> ?`, [...historyArgs, job.id]);
    await connection.query('DELETE FROM learning_recovery_decisions WHERE reset_id = ?', [job.id]);
    await connection.query(`UPDATE learning_recovery_referrals
      SET case_id = 0, reason = '', decline_reason = NULL WHERE reset_id = ?`, [job.id]);
    await connection.query(`UPDATE learning_data_resets SET user_id = 0, active_profile_user_id = NULL,
      status = 'purged', purged_at = UTC_TIMESTAMP(3), recovery_reference = NULL,
      recovery_email = NULL, replacement_user_id = NULL WHERE id = ? AND kind = 'profile'`, [job.id]);
  }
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
    const caseScope = job.recovery_email
      ? 'c.customer_email = ? AND (c.created_at < ? OR c.id IN (SELECT case_id FROM learning_recovery_referrals WHERE reset_id = ?))'
      : 'c.customer_email = ?';
    const caseArgs = job.recovery_email ? [...emailScope, job.id] : emailScope;
    await connection.query(`DELETE e FROM support_case_events e JOIN support_cases c ON c.id = e.case_id
      WHERE ${caseScope}`, caseArgs);
    await connection.query(`DELETE c FROM support_cases c WHERE ${caseScope}`, caseArgs);
    await connection.query('DELETE FROM user_moderation_events WHERE user_id = ?', [job.user_id]);
    await retireRecoveryHistory(connection, job, restoredOwners);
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
