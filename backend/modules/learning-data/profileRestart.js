import { randomUUID } from 'node:crypto';
import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { LEARNING_RESET_GRACE_DAYS } from '../../shared/learningRetention.js';
import { lockRecoverySupportCase, publishRecoveryOutcome } from './learningRecoveryDecisions.js';

export const FRESH_PROFILE_NAME = 'NinetyPTE Student';

export async function stageProfileRestart(connection, user) {
  const [account] = await connection.query(`SELECT id, role, name, email, account_deleted_at, session_version,
    UTC_TIMESTAMP(3) AS requested_at FROM users WHERE id = ? FOR UPDATE`, [user.id]);
  if (account?.role !== 'student' || account.account_deleted_at || account.session_version !== (user.sessionVersion ?? 0)) {
    throw Object.assign(new Error('This student session can no longer delete the profile.'), { statusCode: 409 });
  }

  const [restoring] = await connection.query(`SELECT id FROM learning_data_resets
    WHERE replacement_user_id = ? AND status = 'restoring' LIMIT 1 FOR UPDATE`, [user.id]);
  if (restoring) {
    throw Object.assign(new Error('Your profile is being updated. Please try again shortly.'), { statusCode: 409 });
  }

  // Keep the closed owner address usable only as an internal identifier. The
  // original login, Google binding and account restrictions follow the new owner.
  const [credentials] = await connection.query('SELECT password_hash, google_id FROM users WHERE id = ?', [user.id]);
  await connection.query(`UPDATE users SET account_deleted_at = ?, session_version = session_version + 1,
    moderation_version = moderation_version + 1, email = ?, password_hash = NULL, google_id = NULL
    WHERE id = ?`, [account.requested_at, `retired-${randomUUID()}@profile-reset.invalid`, user.id]);
  const replacement = await connection.query(`INSERT INTO users
    (name, email, password_hash, auth_provider, google_id, email_verified, flagged_at, profile_restarted, account_number_key, audio_privacy,
      student_restricted, student_restricted_until, dashboard_restricted, dashboard_restricted_until)
    SELECT ?, ?, ?, auth_provider, ?, email_verified, flagged_at, 1, COALESCE(account_number_key, id), audio_privacy,
      student_restricted, student_restricted_until, dashboard_restricted, dashboard_restricted_until
    FROM users WHERE id = ?`, [FRESH_PROFILE_NAME, account.email, credentials.password_hash, credentials.google_id, user.id]);
  await connection.query(`UPDATE learning_data_resets SET replacement_user_id = ?
    WHERE replacement_user_id = ? AND (user_id = 0
      OR (active_profile_user_id IS NOT NULL AND status IN ('hiding', 'pending', 'purging')))`,
  [replacement.insertId, user.id]);
  return connection.query(`INSERT INTO learning_data_resets
    (user_id, active_profile_user_id, replacement_user_id, recovery_email, requested_by_name, kind, status, requested_at, purge_at)
    VALUES (?, ?, ?, ?, ?, 'profile', 'hiding', ?, DATE_ADD(?, INTERVAL ${LEARNING_RESET_GRACE_DAYS} DAY))`,
  [user.id, user.id, replacement.insertId, account.email, account.name, account.requested_at, account.requested_at]);
}

const profileDataTables = {
  billing: ['user_subscriptions', 'payment_transactions', 'exam_voucher_orders', 'payment_confirmations', 'referral_rewards',
    'mock_vouchers', 'voucher_notifications'],
  cms: ['job_application_updates', 'job_application_recycle_bin', 'job_resumes'],
  notify: ['user_notifications', 'support_tickets'],
};

const restoreTables = {
  ...profileDataTables,
  billing: [...profileDataTables.billing, 'mock_pack_unlocks'],
  cms: [...profileDataTables.cms, 'job_applications'],
  promo: ['discount_redemptions', 'system_discount_offers', 'referral_profiles', 'referral_events'],
};
const prepared = new Map();

async function profileDataSource(domain) {
  if (!prepared.has(domain)) {
    prepared.set(domain, ensureTables(domain, restoreTables[domain]).catch(error => {
      prepared.delete(domain);
      throw error;
    }));
  }
  await prepared.get(domain);
  return getDataSource(domain);
}

export async function mergeRestartedProfileData(job) {
  const archived = job.user_id;
  const current = job.replacement_user_id;
  for (const [domain, tables] of Object.entries(profileDataTables)) {
    const source = await profileDataSource(domain);
    await source.transaction(async manager => {
      for (const table of tables) {
        await manager.query(`UPDATE ${table} SET user_id = ? WHERE user_id = ?`, [current, archived]);
      }
      if (domain === 'billing') {
        await manager.query('UPDATE IGNORE mock_pack_unlocks SET user_id = ? WHERE user_id = ?', [current, archived]);
        await manager.query('DELETE FROM mock_pack_unlocks WHERE user_id = ?', [archived]);
        await manager.query('UPDATE IGNORE referral_rewards SET referred_user_id = ? WHERE referred_user_id = ?', [current, archived]);
        await manager.query('UPDATE referral_rewards SET referred_user_id = NULL WHERE referred_user_id = ?', [archived]);
      }
      if (domain === 'cms') {
        await manager.query('UPDATE IGNORE job_applications SET user_id = ? WHERE user_id = ?', [current, archived]);
        // A job can have one live application per student. Preserve the older
        // version through the job board's existing application history.
        await manager.query(`INSERT INTO job_application_recycle_bin
          (id, job_id, user_id, data_json, created_at, stage, revision, trashed_at)
          SELECT UUID(), job_id, ?, data_json, created_at, stage, revision, UTC_TIMESTAMP()
          FROM job_applications WHERE user_id = ?`, [current, archived]);
        await manager.query('DELETE FROM job_applications WHERE user_id = ?', [archived]);
      }
    });
  }
  const promo = await profileDataSource('promo');
  await promo.transaction(async manager => {
    // Keep both redemption records. There is only one welcome eligibility
    // marker per student, and any earlier welcome credit still counts.
    await manager.query(`UPDATE discount_redemptions old
      LEFT JOIN discount_redemptions current ON current.welcome_user_id = ?
      SET old.user_id = ?, old.welcome_user_id = CASE WHEN old.welcome_user_id = ? AND current.id IS NULL THEN ? ELSE NULL END
      WHERE old.user_id = ?`, [current, current, archived, current, archived]);
    await manager.query('UPDATE IGNORE system_discount_offers SET user_id = ? WHERE user_id = ?', [current, archived]);
    await manager.query('DELETE FROM system_discount_offers WHERE user_id = ?', [archived]);
    await manager.query(`UPDATE referral_profiles current JOIN referral_profiles old ON old.user_id = ?
      SET current.points_balance = current.points_balance + old.points_balance,
        current.total_invited = current.total_invited + old.total_invited WHERE current.user_id = ?`, [archived, current]);
    await manager.query('UPDATE IGNORE referral_profiles SET user_id = ? WHERE user_id = ?', [current, archived]);
    await manager.query('DELETE FROM referral_profiles WHERE user_id = ?', [archived]);
    await manager.query('UPDATE referral_events SET referrer_user_id = ? WHERE referrer_user_id = ?', [current, archived]);
    await manager.query('UPDATE referral_events SET referred_user_id = ? WHERE referred_user_id = ?', [current, archived]);
  });
}

export async function finishRestartedProfileRecovery(connection, job) {
  await connection.startTransaction();
  try {
    await lockRecoverySupportCase(connection, job.id);
    const [previous] = await connection.query('SELECT referral_code AS referralCode FROM users WHERE id = ? FOR UPDATE', [job.user_id]);
    if (previous?.referralCode) await connection.query('UPDATE users SET referral_code = NULL WHERE id = ?', [job.user_id]);
    const merged = await connection.query(`UPDATE users current JOIN users old ON old.id = ?
      SET current.name = IF(current.name = ?, old.name, current.name),
        current.phone_code = COALESCE(current.phone_code, old.phone_code), current.phone = COALESCE(current.phone, old.phone),
        current.avatar_url = COALESCE(current.avatar_url, old.avatar_url),
        current.profile_address = COALESCE(current.profile_address, old.profile_address),
        current.profile_photo = COALESCE(current.profile_photo, old.profile_photo),
        current.profile_photo_key = COALESCE(current.profile_photo_key, old.profile_photo_key),
        current.referral_code = COALESCE(current.referral_code, ?),
        current.referral_first_used_at = COALESCE(LEAST(current.referral_first_used_at, old.referral_first_used_at),
          current.referral_first_used_at, old.referral_first_used_at),
        current.signup_referral_code = COALESCE(current.signup_referral_code, IF(old.referrer_user_id <> current.id, old.signup_referral_code, NULL)),
        current.referrer_user_id = COALESCE(current.referrer_user_id, IF(old.referrer_user_id <> current.id, old.referrer_user_id, NULL))
      WHERE current.id = ? AND current.account_deleted_at IS NULL AND current.email = ?`,
    [job.user_id, FRESH_PROFILE_NAME, previous?.referralCode ?? null, job.replacement_user_id, job.recovery_email]);
    if (!merged.affectedRows) throw new Error('The live profile changed during recovery.');
    await connection.query(`UPDATE users SET signup_referral_code = IF(id = ?, NULL, signup_referral_code),
      referrer_user_id = IF(id = ?, NULL, ?) WHERE referrer_user_id = ?`,
    [job.replacement_user_id, job.replacement_user_id, job.replacement_user_id, job.user_id]);
    await connection.query('UPDATE IGNORE user_profiles SET user_id = ? WHERE user_id = ?', [job.replacement_user_id, job.user_id]);
    await connection.query('DELETE FROM user_profiles WHERE user_id = ?', [job.user_id]);
    await connection.query('DELETE FROM password_resets WHERE user_id = ?', [job.user_id]);
    await connection.query(`UPDATE users SET name = 'Retired profile', phone = NULL, phone_code = NULL,
      avatar_url = NULL, profile_address = NULL, profile_photo = NULL, profile_photo_key = NULL,
      referrer_user_id = NULL, signup_referral_code = NULL WHERE id = ?`, [job.user_id]);
    await connection.query(`UPDATE learning_data_resets SET replacement_user_id = ?
      WHERE replacement_user_id = ? AND status = 'restored'`, [job.replacement_user_id, job.user_id]);
    const updated = await connection.query(`UPDATE learning_data_resets SET status = 'restored', restored_at = UTC_TIMESTAMP(3),
      active_profile_user_id = NULL, recovery_email = NULL WHERE id = ? AND status = 'restoring'`, [job.id]);
    if (updated.affectedRows) await publishRecoveryOutcome(connection, job.id, 'approved');
    await connection.commitTransaction();
  } catch (error) {
    await connection.rollbackTransaction();
    throw error;
  }
}
