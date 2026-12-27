import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { LEARNING_RESET_GRACE_DAYS } from '../../shared/learningRetention.js';
import { learningTables, retiredLearningDate, storedLearningDay } from './learningDataPolicy.js';

const resetTable = 'learning_data_resets';
const tables = Object.entries(learningTables);
const batchSize = 200;
const recordingScope = "purpose = 'user_recording' AND owner_user_id IS NOT NULL AND file_url LIKE '/api/media/voice/%'";
let resetSchema;
const dataSchemas = new Map();

function ensureResetSchema() {
  resetSchema ??= ensureTables('auth', [resetTable]).catch(error => { resetSchema = null; throw error; });
  return resetSchema;
}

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
  let locked = false;
  try {
    const [result] = await connection.query('SELECT GET_LOCK(?, ?) AS locked', [name, wait]);
    locked = Number(result.locked) === 1;
    return locked ? await callback(connection) : skip;
  } finally {
    try {
      if (locked) await connection.query('SELECT RELEASE_LOCK(?)', [name]);
    } finally {
      await connection.release();
    }
  }
}

const userLock = userId => `ninetypte-learning-user-${userId}`;
const iso = value => value ? new Date(value).toISOString() : null;

export async function getLearningResetStatus(userId) {
  await ensureResetSchema();
  const source = await getDataSource('auth');
  const [active] = await source.query(`SELECT id, status, requested_at, purge_at, purge_at > UTC_TIMESTAMP(3) AS can_restore
    FROM ${resetTable} WHERE active_user_id = ?`, [userId]);
  const [previous] = await source.query(`SELECT requested_at FROM ${resetTable}
    WHERE user_id = ? AND status = 'purged' ORDER BY requested_at DESC LIMIT 1`, [userId]);
  return {
    reset: active ? {
      id: String(active.id), status: active.status, requestedAt: iso(active.requested_at), purgeAt: iso(active.purge_at),
      canRestore: active.status === 'pending' && Boolean(Number(active.can_restore)),
    } : null,
    purgedThrough: iso(previous?.requested_at),
  };
}

export async function saveLearningEvaluation(userId, startedAt, save) {
  await ensureResetSchema();
  const result = await withLearningLock(userLock(userId), async connection => {
    const [reset] = await connection.query(`SELECT id FROM ${resetTable}
      WHERE user_id = ? AND requested_at >= ? AND status IN ('hiding','pending','restoring','purging','purged') LIMIT 1`, [userId, startedAt]);
    if (reset) throw failure('This evaluation was cleared by a learning history reset.', 409);
    return save();
  });
  if (result === skip) throw failure('Learning history is being updated. Please retry.', 409);
  return result;
}

async function updateHiddenRows(job, restoring = false) {
  for (const [table, { database, age = 'created_at', owner = 'user_id', recording, replaceUnique, composite }] of tables) {
    await ensureLearningTable(table, database);
    const source = await getDataSource(database);
    const scope = recording ? ` AND ${recordingScope}` : '';
    const preserveDate = age === 'updated_at' ? ', updated_at = updated_at' : '';
    if (restoring) {
      // A newer same-day aggregate, note or appearance created after reset takes precedence.
      await source.query(`UPDATE ${replaceUnique || composite ? 'IGNORE ' : ''}${table}
        SET learning_reset_id = 0${preserveDate}
        WHERE learning_reset_id = ? AND ${owner} = ? AND ${age} > ${retiredLearningDate(age)}${scope}`, [job.id, job.user_id]);
    } else {
      const dateOnly = storedLearningDay(age);
      const cutoff = dateOnly ? iso(job.requested_at).slice(0, 10) : new Date(job.requested_at).getTime() / 1000;
      await source.query(`UPDATE ${table} SET learning_reset_id = ?${preserveDate}
        WHERE ${owner} = ? AND learning_reset_id = 0 AND ${age} <= ${dateOnly ? '?' : 'FROM_UNIXTIME(?)'}
          AND ${age} > ${retiredLearningDate(age)}${scope}`, [job.id, job.user_id, cutoff]);
    }
  }
}

async function hideReset(connection, job) {
  await updateHiddenRows(job);
  await connection.query(`UPDATE ${resetTable} SET status = 'pending' WHERE id = ? AND status = 'hiding'`, [job.id]);
}

export async function requestLearningReset(userId) {
  await ensureResetSchema();
  const result = await withLearningLock(userLock(userId), async connection => {
    let [job] = await connection.query(`SELECT * FROM ${resetTable} WHERE active_user_id = ?`, [userId]);
    if (!job) {
      const inserted = await connection.query(`INSERT INTO ${resetTable} (user_id, active_user_id, status, requested_at, purge_at)
        VALUES (?, ?, 'hiding', UTC_TIMESTAMP(3), DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ${LEARNING_RESET_GRACE_DAYS} DAY))`, [userId, userId]);
      [job] = await connection.query(`SELECT * FROM ${resetTable} WHERE id = ?`, [inserted.insertId]);
    }
    if (job.status === 'hiding') await hideReset(connection, job);
  });
  if (result === skip) throw failure('Learning history is being updated. Please retry.', 409);
  return getLearningResetStatus(userId);
}

async function restoreReset(connection, job) {
  await updateHiddenRows(job, true);
  await connection.query(`UPDATE ${resetTable} SET status = 'restored', restored_at = UTC_TIMESTAMP(3), active_user_id = NULL
    WHERE id = ? AND status = 'restoring'`, [job.id]);
}

export async function restoreLearningReset(userId, actorId, resetId) {
  await ensureResetSchema();
  const result = await withLearningLock(userLock(userId), async connection => {
    const [job] = await connection.query(`SELECT *, purge_at > UTC_TIMESTAMP(3) AS can_restore FROM ${resetTable}
      WHERE id = ? AND active_user_id = ?`, [resetId, userId]);
    if (!job || (job.status !== 'restoring' && (job.status !== 'pending' || !Number(job.can_restore)))) {
      throw failure('This reset is no longer available to restore.', 409);
    }
    if (job.status === 'pending') await connection.query(`UPDATE ${resetTable} SET status = 'restoring', restored_by = ? WHERE id = ?`, [actorId, job.id]);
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
      const [asset] = await manager.query(`SELECT owner_user_id AS ownerId, asset_key AS assetKey, file_url AS fileUrl,
        storage_provider AS storageProvider, storage_path AS storagePath FROM media_assets
        WHERE id = ? AND ${recordingScope} AND (${where}) FOR UPDATE`, [id, ...args]);
      if (!asset) return;
      if (!/^voice_\d+_[a-f0-9]{20}$/.test(asset.assetKey) || !asset.assetKey.startsWith(`voice_${asset.ownerId}_`) ||
        asset.fileUrl !== `/api/media/voice/${asset.assetKey}`) throw new Error('Invalid learning recording reference.');
      await removeUserVoiceFiles(asset);
      try {
        await manager.query('DELETE FROM media_blobs WHERE asset_key = ?', [asset.assetKey]);
      } catch (error) {
        if (error.code !== 'ER_NO_SUCH_TABLE') throw error;
      }
      await manager.query('DELETE FROM media_assets WHERE id = ?', [id]);
    });
  }
  return rows.length;
}

async function purgeLearningRows(table, definition, job) {
  const { database, owner = 'user_id', age = 'created_at', recording } = definition;
  await ensureLearningTable(table, database);
  const source = await getDataSource(database);
  const where = job ? `learning_reset_id = ? AND ${owner} = ?` : `${age} <= ${retiredLearningDate(age)}`;
  const args = job ? [job.id, job.user_id] : [];
  if (recording) return purgeRecordings(source, where, args);
  const result = await source.query(`DELETE FROM ${table} WHERE ${where} LIMIT ?`, [...args, batchSize]);
  return Number(result.affectedRows);
}

async function advanceReset(id, userId) {
  const result = await withLearningLock(userLock(userId), async connection => {
    const [job] = await connection.query(`SELECT *, purge_at <= UTC_TIMESTAMP(3) AS due FROM ${resetTable}
      WHERE id = ? AND active_user_id = ?`, [id, userId]);
    if (!job) return;
    if (job.status === 'hiding') await hideReset(connection, job);
    if (job.status === 'restoring') {
      await restoreReset(connection, job);
      return;
    }
    if (!Number(job.due)) return;
    await connection.query(`UPDATE ${resetTable} SET status = 'purging' WHERE id = ?`, [id]);
    let more = false;
    for (const [table, definition] of tables) {
      if (await purgeLearningRows(table, definition, job) >= batchSize) more = true;
    }
    if (!more) await connection.query(`UPDATE ${resetTable} SET status = 'purged', active_user_id = NULL WHERE id = ?`, [id]);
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
