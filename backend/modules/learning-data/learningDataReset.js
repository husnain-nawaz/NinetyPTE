import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { LEARNING_RESET_GRACE_DAYS } from '../../shared/learningRetention.js';
import { learningRecordingScope as recordingScope, learningTables, recoverableLearningData, retiredLearningDate, storedLearningDay } from './learningDataPolicy.js';
import { getPaidLearningRetention, withPaidLearningRetention } from './paidLearningRetention.js';
import { ensureSupportTables } from '../support/supportAccess.js';
import { purgeProfileAccount } from './profileDeletionPurge.js';
import { ensureResetSchema, getExternalRecordingCutoffs } from './learningDataAccess.js';
import { lockRecoverySupportCase, publishRecoveryOutcome, recordRecoveryDecision } from './learningRecoveryDecisions.js';
import { finishRestartedProfileRecovery, mergeRestartedProfileData, stageProfileRestart } from './profileRestart.js';
import { captureResetStorage } from './resetStorageAudit.js';

export { ensureResetSchema } from './learningDataAccess.js';

const resetTable = 'learning_data_resets';
const tables = Object.entries(learningTables);
const batchSize = 200;
const dataSchemas = new Map();

function ensureLearningTable(table, database) {
  if (!dataSchemas.has(table)) {
    const related = table === 'mock_sessions' ? ['mock_responses', 'mock_score_reports'] :
      table === 'ai_evaluations' ? ['community_recordings'] : [];
    dataSchemas.set(table, ensureTables(database, [table, ...related]).catch(error => {
      dataSchemas.delete(table);
      throw error;
    }));
  }
  return dataSchemas.get(table);
}

const failure = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const skip = Symbol('lock unavailable');

async function withLearningLock(name, callback, wait = 5) {
  const source = await getDataSource('auth');
  const connection = source.createQueryRunner();
  try {
    return await withConnectionLock(connection, name, callback, wait);
  } finally {
    await connection.release();
  }
}

async function withConnectionLock(connection, name, callback, wait = 5) {
  const [result] = await connection.query('SELECT GET_LOCK(?, ?) AS locked', [name, wait]);
  if (Number(result.locked) !== 1) return skip;
  try {
    return await callback(connection);
  } finally {
    await connection.query('SELECT RELEASE_LOCK(?)', [name]);
  }
}

const userLock = userId => `ninetypte-learning-user-${userId}`;
const iso = value => value ? new Date(value).toISOString() : null;

export async function getLearningResetStatus(userId, { staff = false } = {}) {
  await ensureResetSchema();
  const source = await getDataSource('auth');
  const [active] = await source.query(`SELECT r.id, r.status, r.requested_at, r.purge_at,
    r.purge_at > UTC_TIMESTAMP(3) AS can_restore, q.declined_at
    FROM ${resetTable} r LEFT JOIN learning_recovery_referrals q ON q.reset_id = r.id
    WHERE r.active_user_id = ?`, [userId]);
  const [previous] = await source.query(`SELECT requested_at FROM ${resetTable}
    WHERE user_id = ? AND status = 'purged' ORDER BY requested_at DESC LIMIT 1`, [userId]);
  return {
    reset: active ? {
      id: String(active.id), status: staff ? active.status : 'removed', requestedAt: iso(active.requested_at),
      ...(staff && {
        purgeAt: iso(active.purge_at),
        canRestore: active.status === 'pending' && Boolean(Number(active.can_restore)) && !active.declined_at,
        ...(active.declined_at && { declinedAt: iso(active.declined_at) }),
        ...(active.status === 'pending' && { referralReady: Boolean(await getRecoverableLearningResetId(userId)) }),
      }),
    } : null,
    purgedThrough: iso(previous?.requested_at),
  };
}

export async function getStudentLearningHistory(userId) {
  await ensureResetSchema();
  const source = await getDataSource('auth');
  const [status, retainUntil, profiles] = await Promise.all([
    getLearningResetStatus(userId), getPaidLearningRetention(userId).catch(() => undefined),
    source.query(`SELECT user_id FROM ${resetTable} WHERE replacement_user_id = ? AND status = 'restored' AND user_id > 0
      ORDER BY requested_at DESC`, [userId]),
  ]);
  return { ...status, recoveredProfileIds: profiles.map(row => row.user_id),
    ...(retainUntil === undefined ? { retentionUnknown: true } : { retainUntil }) };
}

export async function getRecoverableLearningResetId(userId) {
  await Promise.all([ensureResetSchema(), ensureSupportTables()]);
  const source = await getDataSource('auth');
  const [reset] = await source.query(`SELECT r.id FROM ${resetTable} r
    JOIN users u ON u.id = r.user_id AND u.account_deleted_at IS NULL
    JOIN learning_recovery_referrals q ON q.reset_id = r.id
    JOIN support_cases c ON c.id = q.case_id AND c.customer_email = u.email
    WHERE r.active_user_id = ? AND r.status = 'pending' AND r.purge_at > UTC_TIMESTAMP(3) AND q.declined_at IS NULL
      AND c.retention_state = 'active' AND c.status IN ('open', 'in_progress')
      AND NULLIF(TRIM(c.reference), '') IS NOT NULL AND c.updated_at >= r.requested_at`, [userId]);
  return reset ? String(reset.id) : null;
}

export async function saveLearningChange(userId, startedAt, save) {
  await ensureResetSchema();
  const result = await withLearningLock(userLock(userId), async connection => {
    const [reset] = await connection.query(`SELECT id FROM ${resetTable}
      WHERE user_id = ? AND (requested_at >= ? OR active_profile_user_id = ?
        OR (active_user_id = ? AND status IN ('hiding','restoring'))) LIMIT 1`, [userId, startedAt, userId, userId]);
    const [account] = await connection.query('SELECT id FROM users WHERE id = ? AND account_deleted_at IS NULL', [userId]);
    if (reset || !account) throw failure('This request started before the account history changed. Please try again.', 409);
    return save();
  });
  if (result === skip) throw failure('Learning history is being updated. Please retry.', 409);
  return result;
}

async function updateHiddenRows(job, restoring = false, retainUntil = null) {
  const replacement = restoring ? job.replacement_user_id : null;
  for (const [table, { database, age = 'created_at', owner = 'user_id', recording, replaceUnique, composite }] of tables) {
    await ensureLearningTable(table, database);
    const source = await getDataSource(database);
    const scope = recording ? ` AND ${recordingScope}` : '';
    const preserveDate = age === 'updated_at' ? ', updated_at = updated_at' : '';
    if (restoring) {
      // A newer same-day aggregate, note or appearance created after reset takes precedence.
      const mergeExisting = replaceUnique || composite || (replacement && table === 'voice_pitch_results');
      const origin = replacement && recording ? ', recording_origin_owner_id = COALESCE(recording_origin_owner_id, owner_user_id)' : '';
      if (replacement && table === 'mock_sessions') {
        await source.query(`UPDATE mock_score_reports report JOIN mock_sessions session ON session.id = report.session_id
          SET report.user_id = ? WHERE session.user_id = ? AND session.learning_reset_id = ?
            AND ${recoverableLearningData(table, 'session')}`, [replacement, job.user_id, job.id, retainUntil]);
      }
      const sql = `UPDATE ${mergeExisting ? 'IGNORE ' : ''}${table}
        SET learning_reset_id = 0${origin}${replacement ? `, ${owner} = ?` : ''}${preserveDate}
        WHERE learning_reset_id = ? AND ${owner} = ?${scope} AND ${recoverableLearningData(table)}`;
      const args = [...(replacement ? [replacement] : []), job.id, job.user_id, retainUntil];
      if (mergeExisting) await source.query(sql, args);
      else await updateInBatches(source, sql, args);
    } else {
      const dateOnly = storedLearningDay(age);
      const cutoff = dateOnly ? iso(job.requested_at).slice(0, 10) : new Date(job.requested_at).getTime() / 1000;
      const entireProfile = job.kind === 'profile';
      await updateInBatches(source, `UPDATE ${table} SET learning_reset_id = ?${preserveDate}
        WHERE ${owner} = ? AND learning_reset_id = 0${entireProfile ? '' : ` AND ${age} <= ${dateOnly ? '?' : 'FROM_UNIXTIME(?)'}`}${scope}`,
      [job.id, job.user_id, ...(entireProfile ? [] : [cutoff])]);
    }
  }
}

async function updateInBatches(source, sql, args) {
  const size = 1000;
  for (;;) {
    const result = await source.query(`${sql} LIMIT ${size}`, args);
    if (result.affectedRows < size) return;
  }
}

async function hideReset(connection, job) {
  await updateHiddenRows(job);
  await connection.query(`UPDATE ${resetTable} SET status = 'pending' WHERE id = ? AND status = 'hiding'`, [job.id]);
}

function preResetExternalRecordings(job, purgedThrough) {
  return {
    sql: `owner_user_id = ? AND learning_reset_id = 0 AND purpose = 'user_recording' AND storage_provider = 'external'
      AND created_at <= FROM_UNIXTIME(?)${purgedThrough ? ' AND created_at > FROM_UNIXTIME(?)' : ''}`,
    args: [job.user_id, new Date(job.requested_at).getTime() / 1000, ...(purgedThrough ? [new Date(purgedThrough).getTime() / 1000] : [])],
  };
}

async function archiveLegacyExternalRecordings(job, purgedThrough) {
  const { sql, args } = preResetExternalRecordings(job, purgedThrough);
  await ensureLearningTable('media_assets', 'media');
  await updateInBatches(await getDataSource('media'), `UPDATE media_assets SET learning_reset_id = ? WHERE ${sql}`, [job.id, ...args]);
}

export async function requestLearningReset(userId) {
  await ensureResetSchema();
  const result = await withLearningLock(userLock(userId), async connection => {
    const [closed] = await connection.query(`SELECT id FROM ${resetTable} WHERE active_profile_user_id = ?`, [userId]);
    if (closed) throw failure('This profile is closed.', 409);
    const [recovering] = await connection.query(`SELECT id FROM ${resetTable} WHERE replacement_user_id = ? AND status = 'restoring' LIMIT 1`, [userId]);
    if (recovering) throw failure('Your profile is being updated. Please try again shortly.', 409);
    let [job] = await connection.query(`SELECT * FROM ${resetTable} WHERE active_user_id = ?`, [userId]);
    if (!job) {
      const inserted = await connection.query(`INSERT INTO ${resetTable} (user_id, active_user_id, requested_by_name, status, requested_at, purge_at)
        SELECT id, id, name, 'hiding', UTC_TIMESTAMP(3), DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ${LEARNING_RESET_GRACE_DAYS} DAY)
        FROM users WHERE id = ?`, [userId]);
      [job] = await connection.query(`SELECT * FROM ${resetTable} WHERE id = ?`, [inserted.insertId]);
    }
    if (job.status === 'hiding') await hideReset(connection, job);
  });
  if (result === skip) throw failure('Learning history is being updated. Please retry.', 409);
  wakeLearningWorker();
  return getLearningResetStatus(userId);
}

export async function requestProfileDeletion(user) {
  await ensureResetSchema();
  const result = await withLearningLock(userLock(user.id), async connection => {
    const [restoring] = await connection.query(`SELECT * FROM ${resetTable}
      WHERE active_user_id = ? AND status = 'restoring' AND restored_by IS NOT NULL`, [user.id]);
    if (restoring) await restoreReset(connection, restoring);
    const existing = await connection.query(`SELECT * FROM ${resetTable} WHERE active_profile_user_id = ?`, [user.id]);
    let [job] = existing;
    if (!job) {
      await connection.startTransaction();
      try {
        const inserted = await stageProfileRestart(connection, user);
        [job] = await connection.query(`SELECT * FROM ${resetTable} WHERE id = ?`, [inserted.insertId]);
        await connection.commitTransaction();
      } catch (error) {
        await connection.rollbackTransaction();
        throw error;
      }
    }
    return { id: String(job.id), purgeAt: iso(job.purge_at) };
  });
  if (result === skip) throw failure('Profile history is being updated. Please retry.', 409);
  wakeLearningWorker();
  return result;
}

async function restoreReset(connection, job) {
  if (job.kind === 'profile' && job.replacement_user_id) {
    const restored = await withConnectionLock(connection, userLock(job.replacement_user_id), async () => {
      const [current] = await connection.query("SELECT id FROM users WHERE id = ? AND email = ? AND role = 'student' AND account_deleted_at IS NULL",
        [job.replacement_user_id, job.recovery_email]);
      if (!current) throw failure('The current student profile is unavailable for recovery.', 409);
      await captureResetStorage(connection, job, ensureLearningTable);
      await withPaidLearningRetention([job.user_id, job.replacement_user_id], async holds => {
        const retainUntil = [holds.get(job.user_id), holds.get(job.replacement_user_id)].filter(Boolean).sort((a, b) => b - a)[0] ?? null;
        await updateHiddenRows(job, true, retainUntil);
        await purgeResetRows(job, true);
      });
      await mergeRestartedProfileData(job);
      await finishRestartedProfileRecovery(connection, job);
    });
    if (restored === skip) throw failure('This profile is being updated. Please try again shortly.', 409);
    return;
  }
  if (job.kind === 'learning') {
    const { purgedThrough } = await getExternalRecordingCutoffs(job.user_id);
    await archiveLegacyExternalRecordings(job, purgedThrough);
  }
  await captureResetStorage(connection, job, ensureLearningTable);
  await withPaidLearningRetention([job.user_id], async holds => {
    await updateHiddenRows(job, true, holds.get(job.user_id) ?? null);
    // Only expired records and older versions of conflicting records are still marked with this reset.
    await purgeResetRows(job, true);
  });
  await connection.startTransaction();
  try {
    await lockRecoverySupportCase(connection, job.id);
    const update = job.kind === 'profile' ? `UPDATE ${resetTable} r JOIN users u ON u.id = r.active_profile_user_id
      SET r.status = 'restored', r.restored_at = UTC_TIMESTAMP(3), r.active_profile_user_id = NULL,
        u.account_deleted_at = NULL, u.moderation_version = u.moderation_version + 1
      WHERE r.id = ? AND r.status = 'restoring' AND u.account_deleted_at = r.requested_at`
      : `UPDATE ${resetTable} SET status = 'restored', restored_at = UTC_TIMESTAMP(3), active_user_id = NULL
        WHERE id = ? AND status = 'restoring'`;
    const updated = await connection.query(update, [job.id]);
    if (updated.affectedRows) await publishRecoveryOutcome(connection, job.id, 'approved');
    await connection.commitTransaction();
  } catch (error) {
    await connection.rollbackTransaction();
    throw error;
  }
}

export async function hasRecoverableLearningRows(userId, resetId, retainUntil = undefined) {
  if (retainUntil === undefined) retainUntil = await getPaidLearningRetention(userId);
  const deadline = retainUntil ? new Date(retainUntil) : null;
  for (const [table, { database, owner = 'user_id', recording }] of tables) {
    await ensureLearningTable(table, database);
    const source = await getDataSource(database);
    const scope = recording ? ` AND ${recordingScope}` : '';
    const [row] = await source.query(`SELECT 1 FROM ${table}
      WHERE learning_reset_id = ? AND ${owner} = ?${scope} AND ${recoverableLearningData(table)} LIMIT 1`, [resetId, userId, deadline]);
    if (row) return true;
    if (recording) {
      const auth = await getDataSource('auth');
      const [job] = await auth.query("SELECT requested_at, user_id FROM learning_data_resets WHERE id = ? AND kind = 'learning'", [resetId]);
      if (!job) continue;
      const { purgedThrough } = await getExternalRecordingCutoffs(userId);
      const { sql, args } = preResetExternalRecordings(job, purgedThrough);
      const [legacy] = await source.query(`SELECT 1 FROM media_assets WHERE ${sql} AND ${recoverableLearningData(table)} LIMIT 1`, [...args, deadline]);
      if (legacy) return true;
    }
  }
  return false;
}

export async function restoreLearningReset(userId, actorId, resetId, caseId, {
  referred = false, kind = 'learning', reason,
} = {}) {
  await Promise.all([ensureResetSchema(), ensureSupportTables()]);
  const result = await withLearningLock(userLock(userId), async connection => {
    let [job] = await connection.query(`SELECT *, purge_at > UTC_TIMESTAMP(3) AS can_restore FROM ${resetTable}
      WHERE id = ? AND kind = ? AND COALESCE(active_user_id, active_profile_user_id) = ?`, [resetId, kind, userId]);
    const approvedRestore = job?.status === 'restoring' && job.restored_by != null;
    if (!job || (!approvedRestore && (job.status !== 'pending' || !Number(job.can_restore)))) {
      throw failure('This reset is no longer available to restore.', 409);
    }
    if (job.status === 'pending') {
      if (referred && kind === 'learning' && !await hasRecoverableLearningRows(userId, resetId)) {
        throw failure('No learning records remain within retention for this reset.', 409);
      }
      await connection.startTransaction();
      try {
        await lockRecoverySupportCase(connection, resetId);
        const started = await connection.query(`UPDATE ${resetTable} r
        JOIN users u ON u.id = r.user_id AND
          IF(r.kind = 'profile', u.account_deleted_at = r.requested_at, u.account_deleted_at IS NULL)
        LEFT JOIN users replacement ON replacement.id = r.replacement_user_id
        JOIN support_cases c ON c.id = ? AND c.customer_email = COALESCE(r.recovery_email, u.email)
        LEFT JOIN learning_recovery_referrals q ON q.reset_id = r.id
        SET r.status = 'restoring', r.restored_by = ?, r.recovery_reference = ?
        WHERE r.id = ? AND COALESCE(r.active_user_id, r.active_profile_user_id) = ? AND r.status = 'pending' AND r.purge_at > UTC_TIMESTAMP(3)
          AND (r.replacement_user_id IS NULL OR (replacement.account_deleted_at IS NULL AND replacement.role = 'student'
            AND replacement.email = r.recovery_email))
          AND c.retention_state = 'active' AND c.status IN ('open', 'in_progress')
          AND NULLIF(TRIM(c.reference), '') IS NOT NULL AND c.updated_at >= r.requested_at
          AND q.declined_at IS NULL AND (q.reset_id IS NULL OR q.case_id = c.id) AND (? = 0 OR q.reset_id IS NOT NULL)`,
        [caseId, actorId, `Support case #${caseId}`, resetId, userId, Number(referred)]);
        if (!started.affectedRows) {
          throw failure('Before the recovery deadline, use an active Support case recorded or updated after this reset with the student’s account email and Tawk conversation reference.', 409);
        }
        await recordRecoveryDecision(connection, resetId, actorId, 'approved', reason || 'Approved against the linked Support case.');
        await connection.commitTransaction();
      } catch (error) {
        await connection.rollbackTransaction();
        throw error;
      }
      [job] = await connection.query(`SELECT * FROM ${resetTable} WHERE id = ?`, [resetId]);
    }
    await restoreReset(connection, job);
  });
  if (result === skip) throw failure('Learning history is being updated. Please retry.', 409);
  return getLearningResetStatus(userId);
}

async function purgeRecordings(source, where, args) {
  const { removeUserVoiceFiles } = await import('../media/voiceStorage.service.js');
  const rows = await source.query(`SELECT id FROM media_assets WHERE ${recordingScope} AND (${where}) LIMIT ?`, [...args, batchSize]);
  for (const { id } of rows) {
    await source.transaction(async manager => {
      const [asset] = await manager.query(`SELECT COALESCE(recording_origin_owner_id, owner_user_id) AS ownerId, asset_key AS assetKey, file_url AS fileUrl,
        storage_provider AS storageProvider, storage_path AS storagePath, recording_move_path AS recordingMovePath FROM media_assets
        WHERE id = ? AND ${recordingScope} AND (${where}) FOR UPDATE`, [id, ...args]);
      if (!asset) return;
      if (asset.storageProvider !== 'external') {
        if (!/^voice_\d+_[a-f0-9]{20}$/.test(asset.assetKey) || !asset.assetKey.startsWith(`voice_${asset.ownerId}_`) ||
          asset.fileUrl !== `/api/media/voice/${asset.assetKey}`) throw new Error('Invalid learning recording reference.');
        await removeUserVoiceFiles(asset);
        try {
          await manager.query('DELETE FROM media_blobs WHERE asset_key = ?', [asset.assetKey]);
        } catch (error) {
          if (error.code !== 'ER_NO_SUCH_TABLE') throw error;
        }
      }
      await manager.query('DELETE FROM media_assets WHERE id = ?', [id]);
    });
  }
  return rows.length;
}

async function purgeLearningRows(table, definition, job, wholeProfile = false) {
  const { database, owner = 'user_id', age = 'created_at', recording, composite } = definition;
  await ensureLearningTable(table, database);
  const source = await getDataSource(database);
  if (job) {
    const where = wholeProfile ? `${owner} = ?` : `learning_reset_id = ? AND ${owner} = ?`;
    const args = wholeProfile ? [job.user_id] : [job.id, job.user_id];
    if (recording) return purgeRecordings(source, where, args);
    const result = await source.query(`DELETE FROM ${table} WHERE ${where} LIMIT ?`, [...args, batchSize]);
    return Number(result.affectedRows);
  }

  const keys = composite ?? ['id'];
  const columns = keys.map(key => storedLearningDay(key) ? `DATE_FORMAT(${key}, '%Y-%m-%d') AS ${key}` : key);
  const where = `${age} <= ${retiredLearningDate(age)}`;
  const scope = recording ? ` AND ${recordingScope}` : '';
  const select = `SELECT ${owner} AS userId, ${columns.join(', ')} FROM ${table} WHERE ${where}${scope}`;
  const revisitLimit = Math.floor(batchSize / 2);
  const revisits = await source.query(`${select} AND learning_recheck_at <= UTC_TIMESTAMP()
    ORDER BY learning_recheck_at, ${age} LIMIT ?`, [revisitLimit]);
  const fresh = await source.query(`${select} AND learning_recheck_at IS NULL ORDER BY ${age} LIMIT ?`, [batchSize - revisits.length]);
  const candidates = [...revisits, ...fresh];
  if (!candidates.length) return 0;
  const byOwner = [...new Set(candidates.map(candidate => Number(candidate.userId)))];
  const auth = await getDataSource('auth');
  const profiles = await auth.query(`SELECT active_profile_user_id AS archived, replacement_user_id AS replacement FROM ${resetTable}
    WHERE active_profile_user_id IN (${byOwner.map(() => '?').join(', ')}) AND replacement_user_id IS NOT NULL
      AND (status = 'restoring' OR (status IN ('hiding','pending') AND purge_at > UTC_TIMESTAMP(3)))`, byOwner);
  const replacements = new Map(profiles.map(row => [row.archived, row.replacement]));

  function matchingKeys(rows) {
    const fields = composite ?? [owner, 'id'];
    const placeholders = rows.map(() => `(${fields.map(() => '?').join(', ')})`);
    return {
      sql: `${where} AND (${fields.join(', ')}) IN (${placeholders.join(', ')})`,
      args: rows.flatMap(row => fields.map(key => key === owner ? row.userId : row[key])),
    };
  }

  await withPaidLearningRetention([...new Set([...byOwner, ...replacements.values()])], async holds => {
    const expired = [];
    const deferred = new Map();
    for (const row of candidates) {
      const ownerId = Number(row.userId);
      const until = [holds.get(ownerId), holds.get(replacements.get(ownerId))].filter(Boolean).sort((a, b) => b - a)[0];
      if (!until) { expired.push(row); continue; }
      const key = iso(until);
      if (!deferred.has(key)) deferred.set(key, []);
      deferred.get(key).push(row);
    }
    for (const [until, rows] of deferred) {
      const { sql, args } = matchingKeys(rows);
      const preserveDate = age === 'updated_at' ? ', updated_at = updated_at' : '';
      await source.query(`UPDATE ${table} SET learning_recheck_at = ?${preserveDate} WHERE ${sql}`, [new Date(until), ...args]);
    }
    if (!expired.length) return;
    const { sql, args } = matchingKeys(expired);
    if (recording) await purgeRecordings(source, sql, args);
    else await source.query(`DELETE FROM ${table} WHERE ${sql}`, args);
  });
  return revisits.length === revisitLimit ? batchSize : candidates.length;
}

async function purgeResetRows(job, finish = false, wholeProfile = false) {
  let more = false;
  for (const [table, definition] of tables) {
    let count = await purgeLearningRows(table, definition, job, wholeProfile);
    while (finish && count >= batchSize) count = await purgeLearningRows(table, definition, job, wholeProfile);
    more ||= count >= batchSize;
  }
  return more;
}

async function purgeRestartedProfile(connection, job) {
  const ancestors = await connection.query(`SELECT user_id FROM ${resetTable}
    WHERE replacement_user_id = ? AND kind = 'profile' AND status = 'restored' AND user_id > 0`, [job.user_id]);
  const owners = [...new Set(ancestors.map(row => row.user_id))];
  if (owners.length) {
    const pending = await connection.query(`SELECT * FROM ${resetTable}
      WHERE active_user_id IN (${owners.map(() => '?').join(', ')})`, owners);
    for (const reset of pending) {
      const more = await withConnectionLock(connection, userLock(reset.user_id), async () => {
        await archiveLegacyExternalRecordings(reset);
        if (reset.status !== 'purging') {
          await captureResetStorage(connection, reset, ensureLearningTable, 'purge');
          await connection.query(`UPDATE ${resetTable} SET status = 'purging' WHERE id = ? AND active_user_id IS NOT NULL`, [reset.id]);
        }
        return purgeResetRows(reset);
      }, 0);
      if (more === true || more === skip) return true;
    }
  }
  return purgeProfileAccount(connection, job, owners);
}

async function advanceReset(id, userId) {
  const result = await withLearningLock(userLock(userId), async connection => {
    const [job] = await connection.query(`SELECT *, purge_at <= UTC_TIMESTAMP(3) AS due FROM ${resetTable}
      WHERE id = ? AND COALESCE(active_user_id, active_profile_user_id) = ?`, [id, userId]);
    if (!job) return;
    if (job.kind === 'profile') {
      const [closed] = await connection.query("SELECT id FROM users WHERE id = ? AND role = 'student' AND account_deleted_at = ?",
        [userId, job.requested_at]);
      if (!closed) return;
    }
    if (job.status === 'hiding') await hideReset(connection, job);
    if (job.status === 'restoring' && job.restored_by != null) {
      await restoreReset(connection, job);
      return;
    }
    if (job.status === 'restoring') {
      // Return unfinished purchase-triggered restores to the approval flow.
      await connection.query(`UPDATE ${resetTable} SET status = 'pending', recovery_reference = NULL WHERE id = ?`, [id]);
    }
    if (!Number(job.due)) return;
    if (job.kind === 'learning') await archiveLegacyExternalRecordings(job);
    if (job.status !== 'purging') {
      await captureResetStorage(connection, job, ensureLearningTable);
      await captureResetStorage(connection, job, ensureLearningTable, 'purge');
      await connection.query(`UPDATE ${resetTable} SET status = 'purging' WHERE id = ?`, [id]);
    }
    const more = await purgeResetRows(job, false, job.kind === 'profile');
    if (!more) {
      if (job.kind === 'profile') return purgeRestartedProfile(connection, job);
      await connection.query(`UPDATE ${resetTable} SET status = 'purged', purged_at = UTC_TIMESTAMP(3), active_user_id = NULL WHERE id = ?`, [id]);
    }
    return more;
  }, 0);
  return result === true;
}

let nextPass;
let pass;
let stopped = true;

export async function runLearningDataMaintenance() {
  await ensureResetSchema();
  const source = await getDataSource('auth');
  const jobs = await source.query(`SELECT id, user_id AS userId FROM ${resetTable}
    WHERE status IN ('hiding', 'restoring') OR (status IN ('pending', 'purging') AND purge_at <= UTC_TIMESTAMP(3))
    ORDER BY id LIMIT 25`);
  let moreWork = jobs.length === 25;
  for (const job of jobs) {
    const more = await advanceReset(job.id, job.userId).catch(error => console.error('[Learning reset]', job.id, error.code || error.message));
    moreWork ||= more === true;
  }
  const unmeasured = await source.query(`SELECT id, user_id FROM ${resetTable}
    WHERE status = 'pending' AND archive_measured_at IS NULL ORDER BY id LIMIT 3`);
  for (const item of unmeasured) {
    await withLearningLock(userLock(item.user_id), async connection => {
      const [job] = await connection.query(`SELECT * FROM ${resetTable} WHERE id = ? AND user_id = ?
        AND status = 'pending' AND archive_measured_at IS NULL`, [item.id, item.user_id]);
      if (job) await captureResetStorage(connection, job, ensureLearningTable);
    }, 0);
  }
  moreWork ||= unmeasured.length === 3;
  await withLearningLock('ninetypte-learning-retention', async () => {
    for (const [table, definition] of tables) {
      for (let batch = 0; batch < 4; batch++) {
        try {
          if (await purgeLearningRows(table, definition) < batchSize) break;
          if (batch === 3) moreWork = true;
        } catch (error) {
          console.error('[Learning retention]', table, error.code || error.message);
          break;
        }
      }
    }
  }, 0);
  return moreWork;
}

function schedulePass(delay) {
  nextPass = setTimeout(() => {
    pass = runLearningDataMaintenance().catch(error => console.error('[Learning retention]', error.code || error.message))
      .then(more => { if (!stopped) schedulePass(more ? 30_000 : 5 * 60_000); })
      .finally(() => { pass = null; });
  }, delay);
  nextPass.unref();
}

function wakeLearningWorker() {
  if (!stopped && !pass) {
    clearTimeout(nextPass);
    schedulePass(100);
  }
}

export function startLearningDataWorker() {
  if (!stopped) return;
  stopped = false;
  schedulePass(60_000);
}

export async function stopLearningDataWorker() {
  stopped = true;
  clearTimeout(nextPass);
  nextPass = null;
  await pass;
}
