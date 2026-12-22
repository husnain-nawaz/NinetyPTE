import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { link, lstat, mkdir, realpath, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { getDataSource } from '../../config/database.js';
import { getQuestionReference } from '../../shared/questionReference.js';
import { questionTrackQueries, sharedQuestionTable } from '../question-bank/questionBankStorage.js';
import { libraryAssetKey } from './managedMediaReference.js';
import { questionMediaStoragePath, isQuestionMediaStoragePath } from './questionMediaPaths.js';

const tracks = ['academic', 'core'];
const fields = { question_audio: 'audioUrl', image: 'imageUrl', video: 'videoUrl' };
const legacyFolders = { question_audio: 'question-audio', image: 'images', video: 'videos' };
const trackLabels = { academic: 'PTE-Academic', core: 'PTE-Core', linked: 'Linked-Academic-Core' };
const assetPattern = /^sha256_[a-f0-9]{64}$/;

function digestRecords(records) {
  const digest = createHash('sha256');
  for (const record of records) digest.update(`${JSON.stringify(record)}\n`);
  return digest.digest('hex');
}

export async function questionBankStorageSnapshot() {
  const banks = sharedQuestionTable ? ['qAcad'] : ['qAcad', 'qCore'];
  return Promise.all(banks.map(async (bank) => {
    const source = await getDataSource(bank);
    const columns = await source.createQueryBuilder()
      .select('col.COLUMN_NAME', 'name')
      .from('information_schema.COLUMNS', 'col')
      .where('col.TABLE_SCHEMA = DATABASE()')
      .andWhere('col.TABLE_NAME = :tableName', { tableName: 'questions' })
      .orderBy('col.ORDINAL_POSITION', 'ASC')
      .getRawMany();
    if (!columns.some(({ name }) => name === 'id') || columns.some(({ name }) => !/^[a-z0-9_]+$/i.test(name))) {
      throw new Error(`Unable to verify the ${bank} question schema.`);
    }
    const names = columns.map(({ name }) => `q.${source.driver.escape(name)}`).join(',');
    const rows = await source.createQueryBuilder()
      .select(`SHA2(JSON_ARRAY(${names}), 256)`, 'fingerprint')
      .from('questions', 'q')
      .orderBy('q.id', 'ASC')
      .getRawMany();
    return { bank, records: rows.length, digest: digestRecords([...columns, ...rows]) };
  }));
}

async function publishedQuestionMedia(track) {
  const sources = await questionTrackQueries(track, (manager) => manager.createQueryBuilder()
    .from('questions', 'q').where('q.is_active = 1'));
  const media = await Promise.all(sources.map(async ({ query, sourceBank }) => {
    const questions = await query.select([
      'q.id AS id', 'q.skill AS skill', 'q.task_slug AS taskSlug', 'q.audio_url AS audioUrl',
      'q.image_url AS imageUrl', 'q.video_url AS videoUrl', 'q.media_asset_id AS mediaAssetId',
    ]).getRawMany();
    return questions.map((question) => ({ ...question, identity: `${sourceBank}/${question.id}`, track }));
  }));
  return media.flat();
}

function ownerMedia(manager, ownerId) {
  return manager.createQueryBuilder().select('media.*').from('media_assets', 'media')
    .where('media.owner_user_id = :ownerId', { ownerId })
    .andWhere("media.purpose IN ('image', 'question_audio', 'video')")
    .andWhere("media.file_url LIKE '/api/media/file/%'")
    .orderBy('media.id', 'ASC');
}

function mediaMetadataDigest(rows) {
  return digestRecords(rows.map(({ storage_path, ...metadata }) => metadata));
}

function assetUsage(assets, questions) {
  const byId = new Map(assets.map((row) => [Number(row.id), row]));
  const byKey = new Map(assets.map((row) => [row.asset_key, row]));
  const references = new Map();
  for (const question of questions) {
    const assetIds = new Set();
    for (const [purpose, field] of Object.entries(fields)) {
      const asset = byKey.get(libraryAssetKey(question[field]));
      if (asset) {
        if (asset.purpose !== purpose) throw new Error(`Unexpected media type in question ${question.id}.`);
        assetIds.add(Number(asset.id));
      }
    }
    const legacy = byId.get(Number(question.mediaAssetId));
    if (legacy && !question[fields[legacy.purpose]]?.trim()) assetIds.add(Number(legacy.id));
    for (const id of assetIds) {
      if (!references.has(id)) references.set(id, new Map());
      const items = references.get(id);
      if (!items.has(question.identity)) {
        const { skill, taskSlug } = question;
        items.set(question.identity, {
          skill, taskSlug, ref: getQuestionReference({ id: question.id, skill, taskSlug }), tracks: new Set(),
        });
      }
      items.get(question.identity).tracks.add(question.track);
    }
  }
  return references;
}

function choosePrimary(asset, usages) {
  if (usages.length <= 1) return usages[0];
  const match = /^ninetypte_([A-Z]+)_(\d+)_.+_(PTE-Academic|PTE-Core|Linked-Academic-Core)\.[^/]+$/.exec(asset.original_name ?? '');
  if (!match) return null;
  const candidates = usages.filter(({ ref }) => ref === `${match[1]}-${match[2]}`);
  if (candidates.length === 1) return candidates[0];
  const forTrack = candidates.filter(({ tracks: membership }) => trackLabels[getTrack(membership)] === match[3]);
  return forTrack.length === 1 ? forTrack[0] : null;
}

function getTrack(membership) {
  return membership.size === 2 ? 'linked' : membership.values().next().value;
}

function isExpectedPath(relative, purpose, assetKey) {
  if (!assetPattern.test(assetKey) || !Object.hasOwn(legacyFolders, purpose)) return false;
  const legacy = `${legacyFolders[purpose]}/library/${assetKey.slice(7, 9)}/${assetKey}`;
  return relative === legacy || isQuestionMediaStoragePath(relative, purpose, assetKey);
}

export async function prepareQuestionMediaLayout(ownerId) {
  const source = await getDataSource('media');
  const [before, assets, academic, core] = await Promise.all([
    questionBankStorageSnapshot(), ownerMedia(source.manager, ownerId).getRawMany(),
    ...tracks.map(publishedQuestionMedia),
  ]);
  const references = assetUsage(assets, [...academic, ...core]);
  const files = [];
  const skipped = {};
  const scopes = {};
  let sharedAcrossModules = 0;
  for (const asset of assets) {
    const { id, asset_key: assetKey, storage_path: from, purpose } = asset;
    const usages = [...(references.get(Number(id))?.values() ?? [])];
    const primary = choosePrimary(asset, usages);
    if (new Set(usages.map(({ skill, taskSlug }) => `${skill}/${taskSlug}`)).size > 1) sharedAcrossModules++;
    const track = primary && getTrack(primary.tracks);
    const to = primary && questionMediaStoragePath({ ...primary, track, purpose, assetKey });
    const size = Number(asset.byte_size);
    const reason = !usages.length ? 'outside-published-question-bank' : !primary ? 'ambiguous-source-question' :
      !to || !isExpectedPath(from, purpose, assetKey) || asset.storage_provider !== 'local' ||
      asset.file_url !== `/api/media/file/${assetKey}` || !Number.isSafeInteger(size) || size < 1 ? 'unsupported-storage' : null;
    if (reason) {
      skipped[reason] = (skipped[reason] ?? 0) + 1;
      continue;
    }
    const scope = `${primary.skill}/${primary.taskSlug}/${track}`;
    scopes[scope] = (scopes[scope] ?? 0) + 1;
    files.push({ id: Number(id), assetKey, from, to, purpose, size });
  }
  const after = await questionBankStorageSnapshot();
  if (digestRecords(before) !== digestRecords(after)) throw new Error('The question bank changed during the storage preview. Run the preview again.');
  return {
    version: 1, ownerId, database: env.databases.media.database, questions: before,
    questionsByTrack: { academic: academic.length, core: core.length },
    mediaDigest: mediaMetadataDigest(assets), libraryFiles: assets.length, scopes, sharedAcrossModules, skipped, files,
  };
}

async function statExact(root, relative, { missing = false } = {}) {
  const absolute = path.resolve(root, relative);
  if (!relative || path.relative(root, absolute).split(path.sep).join('/') !== relative) {
    throw new Error('Invalid media path.');
  }
  try {
    const actual = await realpath(absolute);
    const stat = await lstat(absolute, { bigint: true });
    if (actual !== absolute || !stat.isFile() || !stat.ino) throw new Error(`Unexpected file type: ${relative}`);
    return { absolute, stat };
  } catch (error) {
    if (missing && error.code === 'ENOENT') return null;
    throw error;
  }
}

async function ensureDirectories(root, relative) {
  let directory = root;
  for (const segment of relative.split('/').slice(0, -1)) {
    directory = path.join(directory, segment);
    await mkdir(directory).catch((error) => {
      if (error.code !== 'EEXIST') throw error;
    });
    if (!(await lstat(directory)).isDirectory() || (await realpath(directory)) !== directory) {
      throw new Error('Unexpected directory in the proposed media path.');
    }
  }
}

async function validateBytes(file, ownerId, record) {
  if (file.stat.size !== BigInt(record.size)) throw new Error(`Incorrect file size for asset ${record.id}.`);
  const digest = createHash('sha256').update(`${ownerId}:${record.purpose}:`);
  for await (const chunk of createReadStream(file.absolute)) digest.update(chunk);
  if (`sha256_${digest.digest('hex')}` !== record.assetKey) throw new Error(`Content identity mismatch for asset ${record.id}.`);
}

const sameInode = (left, right) => left.stat.ino === right.stat.ino && left.stat.dev === right.stat.dev;
const batches = async (items, size, run) => {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(run));
};

function validatePlan(plan) {
  if (plan.version !== 1 || plan.database !== env.databases.media.database || !Number.isSafeInteger(plan.ownerId) || plan.ownerId < 1 ||
      !Array.isArray(plan.files) || new Set(plan.files.map(({ id }) => id)).size !== plan.files.length ||
      new Set(plan.files.map(({ to }) => to)).size !== plan.files.length ||
      plan.files.some(({ id, assetKey, purpose, size, from, to }) => !Number.isSafeInteger(id) || id < 1 ||
        !Number.isSafeInteger(size) || size < 1 || !isExpectedPath(from, purpose, assetKey) ||
        !isQuestionMediaStoragePath(to, purpose, assetKey))) {
    throw new Error('Invalid storage migration manifest or database.');
  }
}

async function assertRegistered(manager, plan, destination, { lock = false } = {}) {
  const query = ownerMedia(manager, plan.ownerId);
  if (lock) query.setLock('pessimistic_write');
  const assets = await query.getRawMany();
  if (assets.length !== plan.libraryFiles || mediaMetadataDigest(assets) !== plan.mediaDigest) {
    throw new Error('The media library changed after the preview.');
  }
  const byId = new Map(assets.map((asset) => [Number(asset.id), asset]));
  for (const file of plan.files) {
    const asset = byId.get(file.id);
    if (asset?.asset_key !== file.assetKey || asset.storage_path !== (destination ? file.to : file.from)) {
      throw new Error(`Unexpected live storage path for asset ${file.id}.`);
    }
  }
}

async function checkQuestions(plan) {
  if (digestRecords(await questionBankStorageSnapshot()) !== digestRecords(plan.questions)) {
    throw new Error('The question bank changed after the preview.');
  }
}

export async function verifyQuestionMediaLayout(plan, storageRoot, destination = false) {
  validatePlan(plan);
  const root = await realpath(storageRoot);
  const source = await getDataSource('media');
  await assertRegistered(source.manager, plan, destination);
  await checkQuestions(plan);
  await batches(plan.files, 12, async (record) => {
    const file = await statExact(root, destination ? record.to : record.from);
    await validateBytes(file, plan.ownerId, record);
  });
}

export async function switchQuestionMediaLayout(plan, storageRoot, destination, { beforeSwitch = async () => {} } = {}) {
  validatePlan(plan);
  const root = await realpath(storageRoot);
  const source = await getDataSource('media');
  await verifyQuestionMediaLayout(plan, root, !destination);
  const changes = plan.files.filter(({ from, to }) => from !== to);
  await beforeSwitch();
  await batches(changes, 12, async (record) => {
    const from = destination ? record.from : record.to;
    const to = destination ? record.to : record.from;
    const current = await statExact(root, from);
    await ensureDirectories(root, to);
    await link(current.absolute, path.resolve(root, to)).catch((error) => {
      if (error.code !== 'EEXIST') throw error;
    });
    if (!sameInode(current, await statExact(root, to))) throw new Error(`Unexpected existing target for asset ${record.id}.`);
  });

  // The old paths stay valid until all target paths exist and the database commits.
  await source.transaction(async (manager) => {
    await assertRegistered(manager, plan, !destination, { lock: true });
    await checkQuestions(plan);
    await batches(changes, 24, async (record) => {
      const [before, after] = await Promise.all([statExact(root, record.from), statExact(root, record.to)]);
      if (!sameInode(before, after)) throw new Error(`Media changed while staging asset ${record.id}.`);
    });
    for (let offset = 0; offset < changes.length; offset += 300) {
      const batch = changes.slice(offset, offset + 300);
      const parameters = { ownerId: plan.ownerId, ids: batch.map(({ id }) => id) };
      const cases = batch.map((row, index) => {
        parameters[`id${index}`] = row.id;
        parameters[`path${index}`] = destination ? row.to : row.from;
        return `WHEN :id${index} THEN :path${index}`;
      }).join(' ');
      const result = await manager.getRepository('media_assets').createQueryBuilder().update()
        .set({ storage_path: () => `CASE id ${cases} ELSE storage_path END` })
        .where('owner_user_id = :ownerId AND id IN (:...ids)', parameters)
        .updateEntity(false).execute();
      if (result.affected !== batch.length) throw new Error('Unexpected affected media row count.');
    }
    await assertRegistered(manager, plan, destination);
  });
  return changes.length;
}

export async function removePreviousQuestionMediaPaths(plan, storageRoot, destination = true) {
  validatePlan(plan);
  const root = await realpath(storageRoot);
  await verifyQuestionMediaLayout(plan, root, destination);
  const source = await getDataSource('media');
  const changes = plan.files.filter(({ from, to }) => from !== to);
  let removed = 0;
  const directories = new Set();
  await source.transaction(async (manager) => {
    await assertRegistered(manager, plan, destination, { lock: true });
    const registered = await manager.createQueryBuilder().select('DISTINCT media.storage_path', 'storagePath')
      .from('media_assets', 'media').where('media.storage_path IS NOT NULL').getRawMany();
    const registeredPaths = new Set(registered.map(({ storagePath }) => storagePath));
    for (const record of changes) {
      const oldPath = destination ? record.from : record.to;
      const old = await statExact(root, oldPath, { missing: true });
      if (!old) continue;
      const live = await statExact(root, destination ? record.to : record.from);
      if (registeredPaths.has(oldPath) || !sameInode(old, live)) {
        throw new Error(`The old path for asset ${record.id} cannot be removed safely.`);
      }
    }
    // Each unlink removes only a previously verified alias. The live name remains.
    await batches(changes, 12, async (record) => {
      const oldPath = destination ? record.from : record.to;
      const old = await statExact(root, oldPath, { missing: true });
      if (!old) return;
      const live = await statExact(root, destination ? record.to : record.from);
      if (!sameInode(old, live)) throw new Error(`Media changed while removing the old path for asset ${record.id}.`);
      await unlink(old.absolute);
      removed += 1;
      directories.add(path.dirname(old.absolute));
    });
  });
  for (const directory of directories) {
    await rmdir(directory).catch((error) => {
      if (!['ENOTEMPTY', 'EEXIST', 'ENOENT'].includes(error.code)) throw error;
    });
  }
  return removed;
}
