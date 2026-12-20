import crypto from 'node:crypto';
import { libraryAssetKey } from '../media/managedMediaReference.js';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { env } from '../../config/env.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { CORE_INHERITED_ID_OFFSET, MAX_QUESTION_REFERENCE_ID, parseQuestionReference } from '../../shared/questionReference.js';
import { normalizePassageDocument, passagePlainText } from './questionPassage.js';
import { supportsBothQuestionTracks } from './questionTracks.js';
import { DESCRIBE_IMAGE_CATEGORIES } from './questionVisuals.js';

const VALID_TRACKS = new Set(['academic', 'core']);
const { qAcad, qCore } = env.databases;
const sharedQuestionTable = qAcad.host === qCore.host && qAcad.port === qCore.port && qAcad.database === qCore.database;
const SHARED_TRACK_FILTER = "(published_tracks IS NULL OR published_tracks IN (:track, 'both'))";
const QUESTION_MEDIA_COLUMNS = {
  question_audio: 'audio_url',
  image: 'image_url',
  video: 'video_url',
};

let questionSchemaReady;

function bankKey(track) {
  return track === 'core' ? 'qCore' : 'qAcad';
}

const questionFields = [
  'question_code AS questionCode', 'skill', 'task_slug AS taskSlug', 'title',
  'prompt_text AS promptText', 'prompt_document_json AS promptDocument', 'transcript_text AS transcriptText',
  'media_asset_id AS mediaAssetId', 'audio_url AS audioUrl', 'image_url AS imageUrl', 'image_type AS imageType', 'video_url AS videoUrl',
  'model_answer_json AS modelAnswer', 'difficulty', 'is_prediction AS isPrediction',
  'prediction_month AS predictionMonth', 'is_active AS isActive', 'created_at AS createdAt',
];

async function trackQueries(track, build) {
  const sources = track === 'core' && !sharedQuestionTable ? [true, false] : [false];
  return Promise.all(sources.map(async (inherited) => {
    const source = await getDataSource(bankKey(inherited ? 'academic' : track));
    const id = inherited ? `q.id + ${CORE_INHERITED_ID_OFFSET}` : 'q.id';
    const query = build(source.manager, id).addSelect(id, 'id');
    if (sharedQuestionTable) query.andWhere(SHARED_TRACK_FILTER, { track });
    if (inherited) query.andWhere('q.core_inherited = 1');
    return query.orderBy('q.id', 'DESC');
  }));
}

async function readTrackRows(queries, limit, paging) {
  if (!paging) {
    const blocks = await Promise.all(queries.map((query) => query.limit(limit).getRawMany()));
    return { rows: blocks.flat().slice(0, limit) };
  }
  const { pageSize } = paging;
  const counts = await Promise.all(queries.map(async (query) => (
    Number((await query.clone().select('COUNT(*)', 'total').orderBy().getRawOne()).total)
  )));
  const total = counts.reduce((sum, count) => sum + count, 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(paging.page, totalPages);
  let offset = (page - 1) * pageSize;
  const rows = [];
  for (const [index, query] of queries.entries()) {
    const count = counts[index];
    if (offset >= count) {
      offset -= count;
      continue;
    }
    rows.push(...await query.offset(offset).limit(pageSize - rows.length).getRawMany());
    offset = 0;
    if (rows.length === pageSize) break;
  }
  return { rows, pagination: { page, pageSize, total, totalPages } };
}

export async function listQuestionSearchRows({ track, skill, taskSlug }, { questionIds, beforeId, limit = 250 } = {}) {
  if (questionIds && !questionIds.length) return [];
  const queries = await trackQueries(track, (manager, id) => {
    const query = manager.createQueryBuilder().select([
      'q.question_code AS questionCode', 'q.title AS title', 'q.prompt_text AS promptText', 'q.transcript_text AS transcriptText',
    ]).from('questions', 'q')
      .where('q.is_active = 1')
      .andWhere('q.skill = :skill AND q.task_slug = :taskSlug', { skill, taskSlug });
    if (questionIds) query.andWhere(`${id} IN (:...questionIds)`, { questionIds });
    if (beforeId) query.andWhere(`${id} < :beforeId`, { beforeId });
    return query;
  });
  return (await readTrackRows(queries, limit)).rows;
}

function questionQuery(manager, includeTracks, includeId = true) {
  const query = manager.createQueryBuilder().select(questionFields).from('questions', 'q');
  if (includeId) query.addSelect('q.id', 'id');
  if (sharedQuestionTable && includeTracks) query.addSelect('q.published_tracks', 'publishedTracks');
  if (!sharedQuestionTable && includeTracks) query.addSelect('q.core_inherited', 'coreInherited');
  return query;
}

function questionIdentity({ questionCode, skill, taskSlug }) {
  return JSON.stringify([questionCode.toLowerCase(), skill, taskSlug]);
}

export function ensureQuestionBankTables() {
  questionSchemaReady ??= (async () => {
    await ensureTables('qAcad', ['questions', 'question_bank_tags']);
    if (!sharedQuestionTable) await ensureTables('qCore', ['questions', 'question_bank_tags']);
  })().catch((error) => {
    questionSchemaReady = undefined;
    throw error;
  });
  return questionSchemaReady;
}

export async function listQuestionsByTrack({
  track = 'academic',
  skill,
  taskSlug,
  predictionOnly = false,
  includeInactive = false,
  includeTracks = false,
  questionCode,
  search,
  difficulty,
  status,
  prediction,
  limit = 100,
  beforeId,
  paging,
}) {
  const safeTrack = VALID_TRACKS.has(track) ? track : 'academic';
  const queries = await trackQueries(safeTrack, (manager, id) => {
    const query = questionQuery(manager, includeTracks, false);
    if (!includeInactive || status === 'active') query.andWhere('q.is_active = 1');
    else if (status === 'inactive' || status === 'draft') query.andWhere('q.is_active = 0');
    if (skill) query.andWhere('q.skill = :skill', scalarFields({ skill }));
    if (taskSlug) query.andWhere('q.task_slug = :taskSlug', scalarFields({ taskSlug }));
    if (questionCode) query.andWhere('q.question_code = :questionCode', { questionCode });
    if (search) {
      const text = search.replace(/^#/, '');
      const reference = parseQuestionReference(text);
      const textMatch = "LOCATE(:search, CONCAT_WS(' ', q.question_code, q.title, q.prompt_text)) > 0";
      if (!reference) query.andWhere(textMatch, { search: text });
      else {
        const { id: searchId, taskKeys } = reference;
        const referenceMatch = taskKeys.length
          ? `${id} = :searchId AND CONCAT(q.skill, '/', q.task_slug) IN (:...taskKeys)`
          : `${id} = :searchId`;
        query.andWhere(`(${textMatch} OR (${referenceMatch}))`, { search: text, searchId, taskKeys });
      }
    }
    if (difficulty) query.andWhere('q.difficulty = :difficulty', { difficulty });
    if (predictionOnly || prediction === 'prediction') query.andWhere('q.is_prediction = 1');
    else if (prediction === 'standard') query.andWhere('q.is_prediction = 0');
    const cursor = Number(beforeId);
    if (Number.isSafeInteger(cursor) && cursor > 0) query.andWhere(`${id} < :cursor`, { cursor });
    return query;
  });
  const batchSize = Math.min(Math.max(Math.trunc(Number(limit) || 100), 1), 300);
  const { rows, pagination } = await readTrackRows(queries, batchSize, paging);

  const questions = rows.map(({ publishedTracks, coreInherited, ...row }) => ({
    ...row,
    track: safeTrack,
    isPrediction: Boolean(row.isPrediction),
    isActive: Boolean(row.isActive),
    modelAnswer: parseJsonColumn(row.modelAnswer, null),
    promptDocument: parseJsonColumn(row.promptDocument, null),
    ...(includeTracks && sharedQuestionTable && {
      tracks: publishedTracks && publishedTracks !== 'both' ? [safeTrack] : ['academic', 'core'],
    }),
    ...(includeTracks && coreInherited && { inheritedByCore: true, tracks: ['academic', 'core'] }),
  }));
  const unlinked = includeTracks && !sharedQuestionTable ? questions.filter(({ inheritedByCore }) => !inheritedByCore) : [];
  if (unlinked.length) {
    const source = await getDataSource(safeTrack === 'core' ? 'qAcad' : 'qCore');
    const matches = await source.createQueryBuilder()
      .select('q.question_code', 'questionCode')
      .addSelect('q.skill', 'skill')
      .addSelect('q.task_slug', 'taskSlug')
      .from('questions', 'q')
      .where('q.question_code IN (:...codes)', { codes: unlinked.map(({ questionCode }) => questionCode) })
      .getRawMany();
    const otherQuestionKeys = new Set(matches.map(questionIdentity));
    for (const question of unlinked) {
      question.tracks = otherQuestionKeys.has(questionIdentity(question)) ? ['academic', 'core'] : [safeTrack];
    }
  }
  return pagination ? { items: questions, ...pagination } : questions;
}

export async function listQuestionAttachments(assets) {
  const byAssetId = new Map(assets.map((asset) => [Number(asset.id), asset]));
  const byAssetKey = new Map(assets.map((asset) => [libraryAssetKey(asset.fileUrl), asset]).filter(([key]) => key));
  const attachments = new Map();
  if (!byAssetKey.size) return attachments;

  await ensureQuestionBankTables();
  const columns = Object.values(QUESTION_MEDIA_COLUMNS);
  const assetIds = [...byAssetId.keys()];
  const assetKeys = [...byAssetKey.keys()];
  const banks = sharedQuestionTable ? ['academic'] : [...VALID_TRACKS];
  const banksWithQuestions = await Promise.all(banks.map(async (track) => {
    const source = await getDataSource(bankKey(track));
    const urlMatches = columns.map((column) => (
      `SUBSTRING_INDEX(SUBSTRING_INDEX(SUBSTRING_INDEX(LOWER(TRIM(q.${column})), '/api/media/file/', -1), '?', 1), '#', 1) IN (:...assetKeys)`
    ));
    const query = source.createQueryBuilder()
      .select([
        'q.id AS questionId', 'q.question_code AS questionCode', 'q.skill AS skill', 'q.task_slug AS taskSlug',
        'q.title AS title', 'q.is_active AS isActive', 'q.media_asset_id AS mediaAssetId',
        ...columns.map((column) => `q.${column} AS ${column}`),
      ])
      .from('questions', 'q')
      .where(`q.media_asset_id IN (:...assetIds) OR ${urlMatches.join(' OR ')}`, { assetIds, assetKeys })
      .orderBy('q.id', 'DESC');
    if (sharedQuestionTable) query.addSelect('q.published_tracks', 'publishedTracks');
    else if (track === 'academic') query.addSelect('q.core_inherited', 'coreInherited');
    return [track, await query.getRawMany()];
  }));

  for (const [track, rows] of banksWithQuestions) {
    for (const row of rows) {
      const linkedIds = new Set();
      for (const column of columns) {
        const asset = byAssetKey.get(libraryAssetKey(row[column]));
        if (asset) linkedIds.add(Number(asset.id));
      }
      // Older rows can retain the asset ID alone. An explicit URL takes precedence for that media type.
      const legacyAsset = byAssetId.get(Number(row.mediaAssetId));
      if (legacyAsset && !row[QUESTION_MEDIA_COLUMNS[legacyAsset.purpose]]?.trim()) {
        linkedIds.add(Number(legacyAsset.id));
      }

      const published = sharedQuestionTable ? row.publishedTracks : track;
      const tracks = !row.coreInherited && VALID_TRACKS.has(published) ? [published] : VALID_TRACKS;
      const key = questionIdentity(row);
      for (const id of linkedIds) {
        if (!attachments.has(id)) attachments.set(id, new Map());
        const questions = attachments.get(id);
        if (!questions.has(key)) {
          const { questionCode, skill, taskSlug, title } = row;
          questions.set(key, { questionCode, skill, taskSlug, title, tracks: [] });
        }
        const question = questions.get(key);
        for (const target of tracks) {
          const questionId = row.coreInherited && target === 'core' ? Number(row.questionId) + CORE_INHERITED_ID_OFFSET : row.questionId;
          question.tracks.push({ id: target, questionId, isActive: Boolean(row.isActive) });
        }
      }
    }
  }

  return new Map([...attachments].map(([id, questions]) => [id, [...questions.values()]]));
}

export async function findActivePracticeQuestion({ track, skill, taskSlug, questionId }) {
  if (!questionId || questionId.length > 64 || taskSlug.length > 80) return null;

  await ensureQuestionBankTables();
  const id = Number(questionId);
  const numeric = /^\d+$/.test(questionId) && id > 0 && id <= MAX_QUESTION_REFERENCE_ID;
  const queries = await trackQueries(track, (manager, idField) => {
    const query = manager.createQueryBuilder()
      .select([
        'q.question_code AS questionCode', 'q.title AS title', 'q.prompt_text AS promptText', 'q.transcript_text AS transcriptText',
        'q.audio_url AS audioUrl', 'q.image_url AS imageUrl', 'q.model_answer_json AS modelAnswer',
      ])
      .from('questions', 'q')
      .where('q.is_active = 1')
      .andWhere('q.skill = :skill AND q.task_slug = :taskSlug', { skill, taskSlug });
    const match = numeric ? `(q.question_code = :questionId OR ${idField} = :id)` : 'q.question_code = :questionId';
    return query.andWhere(match, { questionId, id });
  });
  const matches = (await Promise.all(queries.map((query) => query.limit(numeric ? 2 : 1).getRawMany()))).flat();
  const byCode = matches.find((row) => row.questionCode.toLowerCase() === questionId.toLowerCase());
  if (byCode) return { ...byCode, modelAnswer: parseJsonColumn(byCode.modelAnswer, null) };
  const byId = matches[0];
  return byId ? { ...byId, modelAnswer: parseJsonColumn(byId.modelAnswer, null) } : null;
}

function activeQuestionScopes(track, question) {
  if (!question?.isActive) return [];
  const published = sharedQuestionTable ? question.publishedTracks : track;
  const tracks = !question.coreInherited && VALID_TRACKS.has(published) ? [published] : VALID_TRACKS;
  return Array.from(tracks, (target) => ({ track: target, skill: question.skill, taskSlug: question.taskSlug }));
}

function inheritanceConflict(message) {
  return Object.assign(new Error(message), { statusCode: 409 });
}

export async function inheritAcademicQuestionsInCore(questionCodes) {
  const academic = await getDataSource('qAcad');
  return academic.transaction(async (manager) => {
    const query = questionQuery(manager, true).select([
      'q.id AS id', 'q.question_code AS questionCode', 'q.skill AS skill', 'q.task_slug AS taskSlug', 'q.is_active AS isActive',
    ]);
    query.addSelect(sharedQuestionTable ? 'q.published_tracks' : 'q.core_inherited', sharedQuestionTable ? 'publishedTracks' : 'coreInherited');
    const questions = await query.where('q.question_code IN (:...questionCodes)', { questionCodes })
      .orderBy('q.id', 'ASC').setLock('pessimistic_write').getRawMany();
    if (questions.length !== questionCodes.length || questions.some((question) => (
      !question.isActive || question.publishedTracks === 'core' || !supportsBothQuestionTracks(question.skill, question.taskSlug)
    ))) {
      throw inheritanceConflict('Select published PTE Academic questions from tasks available in PTE Core.');
    }

    if (!sharedQuestionTable) {
      const core = await getDataSource('qCore');
      const existing = await core.createQueryBuilder().select('q.id', 'id').from('questions', 'q')
        .where('q.question_code IN (:...questionCodes)', { questionCodes }).limit(1).getRawOne();
      if (existing) throw inheritanceConflict('A selected question code already has a separate PTE Core record.');
    }

    const pending = questions.filter(({ coreInherited, publishedTracks }) => (
      sharedQuestionTable ? publishedTracks === 'academic' : !coreInherited
    ));
    if (pending.length) {
      await manager.createQueryBuilder().update('questions')
        .set(sharedQuestionTable ? { published_tracks: 'both' } : { core_inherited: 1 })
        .where('id IN (:...ids)', { ids: pending.map(({ id }) => id) }).execute();
    }
    return {
      linked: pending.length,
      alreadyLinked: questions.length - pending.length,
      changes: pending.map(({ skill, taskSlug }) => ({ track: 'core', skill, taskSlug })),
    };
  });
}

export async function upsertQuestionInTrack(track, item, { connection, publishToBoth = false } = {}) {
  const safeTrack = VALID_TRACKS.has(track) ? track : 'academic';
  if (!connection) {
    const source = await getDataSource(bankKey(safeTrack));
    const save = () => source.transaction(manager => upsertQuestionInTrack(safeTrack, item, { connection: manager.queryRunner, publishToBoth }));
    const code = String(item.questionCode || '').trim();
    if (sharedQuestionTable || safeTrack !== 'core' || !code) return save();
    const academic = await getDataSource('qAcad');
    return academic.transaction(async (manager) => {
      const existing = await manager.createQueryBuilder().select('q.core_inherited', 'coreInherited').from('questions', 'q')
        .where('q.question_code = :code', { code }).setLock('pessimistic_write').getRawOne();
      if (existing?.coreInherited) throw inheritanceConflict('Edit this inherited question in PTE Academic.');
      return save();
    });
  }
  const { manager } = connection;
  const isDescribeImage = item.skill === 'speaking' && item.taskSlug === 'describe-image';
  const requestedImageType = item.imageType === '' ? null : item.imageType;
  if (requestedImageType != null && (!isDescribeImage || !DESCRIBE_IMAGE_CATEGORIES.includes(requestedImageType))) {
    const error = new Error('Choose a valid Describe Image category.');
    error.statusCode = 400;
    throw error;
  }
  const promptDocument = normalizePassageDocument(item.promptDocument);
  if (item.promptDocument != null && !promptDocument) {
    const error = new Error('The question passage contains unsupported formatting.');
    error.statusCode = 400;
    throw error;
  }
  const promptText = (promptDocument ? passagePlainText(promptDocument) : item.promptText) || null;
  const questionCode =
    String(item.questionCode || '').trim() ||
    `${safeTrack.toUpperCase().slice(0, 4)}-${String(item.taskSlug || 'Q').toUpperCase().slice(0, 8)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const requestedDifficulty = String(item.difficulty ?? '').trim().toLowerCase();
  const difficulty = requestedDifficulty === 'difficult' ? 'hard' : requestedDifficulty;
  const byCode = questionQuery(manager, true).where('q.question_code = :questionCode', { questionCode });
  const previous = await byCode.clone().setLock('pessimistic_write').getRawOne();
  if (previous?.coreInherited && (previous.skill !== item.skill || previous.taskSlug !== item.taskSlug)) {
    throw inheritanceConflict('Remove the Core inheritance before changing this Academic question’s task.');
  }
  if (publishToBoth && previous && (previous.skill !== item.skill || previous.taskSlug !== item.taskSlug)) {
    const error = new Error('This question code already belongs to a different task.');
    error.statusCode = 409;
    throw error;
  }

  const storedPromptDocument = promptDocument
    ? serializeJsonParam(promptDocument, null)
    : item.promptDocument === undefined && previous?.promptText === promptText ? previous.promptDocument : null;
  let imageType = null;
  if (isDescribeImage) {
    imageType = requestedImageType === undefined ? previous?.imageType ?? null : requestedImageType;
  }
  const fields = scalarFields({
    skill: item.skill, task_slug: item.taskSlug, title: item.title,
    prompt_text: promptText, prompt_document_json: storedPromptDocument,
    transcript_text: item.transcriptText || null, media_asset_id: item.mediaAssetId || null,
    audio_url: item.audioUrl || null, image_url: item.imageUrl || null, video_url: item.videoUrl || null,
    image_type: imageType,
    model_answer_json: item.modelAnswer ? serializeJsonParam(item.modelAnswer, null) : null,
    difficulty: ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : null,
    is_prediction: item.isPrediction ? 1 : 0, prediction_month: item.predictionMonth || null,
    is_active: item.isActive === false ? 0 : 1,
  });
  const updateColumns = Object.keys(fields);
  if (sharedQuestionTable && publishToBoth) updateColumns.push('published_tracks');
  const result = await manager.createQueryBuilder().insert().into('questions')
    .values({
      question_code: questionCode, ...fields,
      ...(sharedQuestionTable && { published_tracks: publishToBoth ? 'both' : safeTrack }),
    })
    .orUpdate(updateColumns).updateEntity(false).execute();

  const saved = await byCode.getRawOne();
  if (!saved) return { id: result.raw.insertId, questionCode, track: safeTrack, changes: [] };

  const { publishedTracks, coreInherited, ...question } = saved;
  const changedQuestion = !previous || previous.difficulty !== question.difficulty ||
    previous.title !== question.title || previous.modelAnswer !== question.modelAnswer ||
    previous.isPrediction !== question.isPrediction ||
    previous.imageType !== question.imageType ||
    previous.promptText !== question.promptText || previous.promptDocument !== question.promptDocument ||
    previous.transcriptText !== question.transcriptText ||
    previous.isActive !== question.isActive || previous.skill !== question.skill ||
    previous.taskSlug !== question.taskSlug || previous.publishedTracks !== publishedTracks ||
    previous.audioUrl !== question.audioUrl || previous.imageUrl !== question.imageUrl || previous.videoUrl !== question.videoUrl;
  const changes = changedQuestion
    ? [...activeQuestionScopes(safeTrack, previous), ...activeQuestionScopes(safeTrack, { ...question, publishedTracks, coreInherited })]
    : [];
  return {
    ...question,
    track: safeTrack,
    isPrediction: Boolean(question.isPrediction),
    isActive: Boolean(question.isActive),
    modelAnswer: parseJsonColumn(question.modelAnswer, null),
    promptDocument: parseJsonColumn(question.promptDocument, null),
    ...(coreInherited && { inheritedByCore: true, tracks: ['academic', 'core'] }),
    changes,
  };
}

export async function upsertQuestionInBothTracks(track, item) {
  const questionCode = String(item.questionCode || '').trim() || `BOTH-${crypto.randomUUID()}`;
  const question = { ...item, questionCode };
  const targets = sharedQuestionTable ? [track] : VALID_TRACKS;
  const connections = [];
  try {
    const savedByTrack = {};
    for (const target of targets) {
      const source = await getDataSource(target === 'core' ? 'qCore' : 'qAcad');
      const connection = source.createQueryRunner();
      connections.push(connection);
      await connection.startTransaction();
      savedByTrack[target] = await upsertQuestionInTrack(target, question, { connection, publishToBoth: true });
      if (savedByTrack[target].inheritedByCore) {
        if (track === 'core') throw inheritanceConflict('Edit this inherited question in PTE Academic.');
        break;
      }
    }
    for (const connection of connections) await connection.commitTransaction();
    return {
      ...savedByTrack[track],
      tracks: ['academic', 'core'],
      changes: Object.values(savedByTrack).flatMap(({ changes }) => changes),
    };
  } catch (error) {
    await Promise.allSettled(connections.filter((connection) => connection.isTransactionActive).map((connection) => connection.rollbackTransaction()));
    throw error;
  } finally {
    await Promise.allSettled(connections.map((connection) => connection.release()));
  }
}

export async function deleteQuestionInTrack(track, idOrCode) {
  const safeTrack = VALID_TRACKS.has(track) ? track : 'academic';
  const id = Number(idOrCode);
  const code = String(idOrCode);
  const numeric = Number.isSafeInteger(id) && id > 0;
  if (!sharedQuestionTable && safeTrack === 'core') {
    const academic = await getDataSource('qAcad');
    const inherited = await academic.transaction(async (manager) => {
      const academicId = numeric && id > CORE_INHERITED_ID_OFFSET ? id - CORE_INHERITED_ID_OFFSET : 0;
      const query = manager.createQueryBuilder().select([
        'q.id AS id', 'q.skill AS skill', 'q.task_slug AS taskSlug', 'q.is_active AS isActive',
      ]).from('questions', 'q').where('q.core_inherited = 1');
      if (academicId) query.andWhere('q.id = :academicId', { academicId });
      else query.andWhere('q.question_code = :code', { code });
      const question = await query.setLock('pessimistic_write').getRawOne();
      if (!question) return null;
      await manager.createQueryBuilder().update('questions').set({ core_inherited: 0 })
        .where('id = :id', { id: question.id }).execute();
      const changes = question.isActive ? [{ track: 'core', skill: question.skill, taskSlug: question.taskSlug }] : [];
      return { deleted: true, changes };
    });
    if (inherited) return inherited;
  }
  const source = await getDataSource(bankKey(safeTrack));
  const where = numeric ? '(id = :id OR question_code = :code)' : 'question_code = :code';
  const params = numeric ? { id, code } : { code };
  return source.transaction(async manager => {
    const visible = manager.createQueryBuilder().select(['skill', 'task_slug AS taskSlug', 'is_active AS isActive'])
      .from('questions', 'q').where(where, params);
    if (sharedQuestionTable) visible.andWhere(SHARED_TRACK_FILTER, { track: safeTrack });
    if (!sharedQuestionTable && safeTrack === 'academic') visible.addSelect('core_inherited', 'coreInherited');
    const rows = await visible.setLock('pessimistic_write').getRawMany();
    if (rows.some(({ coreInherited }) => coreInherited)) {
      throw inheritanceConflict('Remove the inherited question from PTE Core before deleting the Academic source.');
    }
    const changes = rows.filter(({ isActive }) => isActive).map(({ skill, taskSlug }) => ({ skill, taskSlug, track: safeTrack }));
    if (sharedQuestionTable) {
      const updated = await manager.createQueryBuilder().update('questions')
        .set({ published_tracks: safeTrack === 'core' ? 'academic' : 'core' })
        .where(where, params).andWhere("(published_tracks IS NULL OR published_tracks = 'both')").execute();
      if (updated.affected) return { deleted: true, changes };
    }
    const remove = manager.createQueryBuilder().delete().from('questions').where(where, params);
    if (sharedQuestionTable) remove.andWhere('published_tracks = :track', { track: safeTrack });
    return { deleted: (await remove.execute()).affected > 0, changes };
  });
}

export async function getQuestionBankSummaryCounts() {
  await ensureQuestionBankTables();
  const banks = sharedQuestionTable ? ['academic'] : [...VALID_TRACKS];
  const entries = await Promise.all(banks.map(async (track) => {
    const source = await getDataSource(bankKey(track));
    const query = source.createQueryBuilder().select(['question_code AS questionCode', 'skill', 'task_slug AS taskSlug'])
      .from('questions', 'q').where('q.is_active = 1');
    if (sharedQuestionTable) query.addSelect('q.published_tracks', 'publishedTracks');
    else if (track === 'academic') query.addSelect('q.core_inherited', 'coreInherited');
    const rows = await query.getRawMany();
    return [track, rows];
  }));

  const counts = { academic: new Map(), core: new Map(), combined: new Map() };
  const seen = new Set();
  const increment = (group, { skill, taskSlug }) => {
    const key = `${skill}/${taskSlug}`;
    const row = counts[group].get(key);
    if (row) row.total += 1;
    else counts[group].set(key, { skill, taskSlug, total: 1 });
  };

  for (const [track, questions] of entries) {
    for (const question of questions) {
      const publishedTrack = sharedQuestionTable ? question.publishedTracks : track;
      if (publishedTrack !== 'core') increment('academic', question);
      if (question.coreInherited || publishedTrack !== 'academic') increment('core', question);

      const key = questionIdentity(question);
      if (seen.has(key)) continue;
      seen.add(key);
      increment('combined', question);
    }
  }

  return Object.fromEntries(Object.entries(counts).map(([group, rows]) => [group, [...rows.values()]]));
}

export async function listActiveQuestionMetadata(track) {
  await ensureQuestionBankTables();
  const queries = await trackQueries(track, (manager) => manager.createQueryBuilder().select([
    'question_code AS questionCode', 'skill', 'task_slug AS taskSlug',
    'is_prediction AS isPrediction', 'created_at AS createdAt',
  ]).from('questions', 'q').where('q.is_active = 1'));
  return (await Promise.all(queries.map((query) => query.getRawMany()))).flat();
}
