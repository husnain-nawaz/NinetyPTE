import crypto from 'node:crypto';
import { Brackets } from 'typeorm';
import { libraryAssetKey } from '../media/managedMediaReference.js';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { getPredictionMonthTags } from '../../shared/predictionCalendar.js';
import { CORE_INHERITED_ID_OFFSET, MAX_QUESTION_REFERENCE_ID, getQuestionReference, parseQuestionReference } from '../../shared/questionReference.js';
import { Questions } from './questionBank.entities.js';
import { normalizePassageDocument, passagePlainText, readPracticePassage } from './questionPassage.js';
import { supportsBothQuestionTracks, supportsTrackSampleAnswers } from './questionTracks.js';
import { DESCRIBE_IMAGE_CATEGORIES } from './questionVisuals.js';
import { bankKey, questionInRecycleBin, questionTrackQueries, sharedQuestionTable, trackQueries } from './questionBankStorage.js';

const VALID_TRACKS = new Set(['academic', 'core']);
const QUESTION_MEDIA_COLUMNS = {
  question_audio: 'audio_url',
  image: 'image_url',
  video: 'video_url',
};

let questionSchemaReady;

const questionColumns = {
  questionCode: 'question_code',
  skill: 'skill',
  taskSlug: 'task_slug',
  title: 'title',
  promptText: 'prompt_text',
  promptDocument: 'prompt_document_json',
  transcriptText: 'transcript_text',
  mediaAssetId: 'media_asset_id',
  audioUrl: 'audio_url',
  imageUrl: 'image_url',
  imageType: 'image_type',
  videoUrl: 'video_url',
  modelAnswer: 'model_answer_json',
  difficulty: 'difficulty',
  isPrediction: 'is_prediction',
  predictionMonth: 'prediction_month',
  isActive: 'is_active',
  createdAt: 'created_at',
};
const questionFields = Object.keys(questionColumns);
const practiceIndexFields = ['questionCode', 'title', 'difficulty', 'isPrediction', 'predictionMonth', 'imageType'];
const scoringQuestionFields = ['questionCode', 'title', 'promptText', 'promptDocument', 'transcriptText', 'audioUrl', 'imageUrl', 'modelAnswer'];

function selectQuestionFields(manager, fields) {
  const query = manager.getRepository(Questions).createQueryBuilder('q').select([]);
  for (const field of fields) query.addSelect(`q.${questionColumns[field]}`, field);
  return query;
}

function readModelAnswer(value, track, skill, taskSlug) {
  const answer = parseJsonColumn(value, null);
  if (!answer || !Object.hasOwn(answer, 'coreSampleAnswer') || !supportsTrackSampleAnswers(skill, taskSlug)) return answer;
  const { sampleAnswer, coreSampleAnswer, ...otherAnswers } = answer;
  const trackSample = track === 'core' ? coreSampleAnswer : sampleAnswer;
  return typeof trackSample === 'string' && trackSample.trim()
    ? { ...otherAnswers, sampleAnswer: trackSample }
    : otherAnswers;
}

function readQuestionContent(row, { track, skill = row.skill, taskSlug = row.taskSlug, includeTrackAnswers = false }) {
  return {
    ...row,
    ...(includeTrackAnswers
      ? { promptDocument: parseJsonColumn(row.promptDocument, null) }
      : readPracticePassage(row.promptDocument, row.promptText)),
    modelAnswer: includeTrackAnswers ? parseJsonColumn(row.modelAnswer, null) : readModelAnswer(row.modelAnswer, track, skill, taskSlug),
  };
}

function applyTaskScope(query, { skill, taskSlug }) {
  if (skill) query.andWhere('q.skill = :skill', scalarFields({ skill }));
  if (taskSlug) query.andWhere('q.task_slug = :taskSlug', scalarFields({ taskSlug }));
  return query;
}

const duplicateContentFields = ['prompt_text', 'transcript_text', 'audio_url', 'image_url', 'video_url']
  .map((column) => `NULLIF(TRIM(q.${column}), '')`).join(', ');

function sortJsonKeys(_key, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]));
}

async function getDuplicateQuestionCounts(track, scope) {
  const queries = await trackQueries(track, (manager) => applyTaskScope(manager.createQueryBuilder()
    .select(`SHA2(JSON_ARRAY(q.skill, q.task_slug, ${duplicateContentFields}), 256)`, 'contentKey')
    .addSelect(`COALESCE(${duplicateContentFields}) IS NOT NULL`, 'hasContent')
    .addSelect('q.prompt_document_json', 'promptDocument')
    .addSelect('q.model_answer_json', 'modelAnswer')
    .from('questions', 'q'), scope), { includeCoreDraftLinks: true });

  // Only decode the documents and answers when the task, text and media match.
  const candidates = new Map();
  for (const row of (await Promise.all(queries.map((query) => query.getRawMany()))).flat()) {
    if (!candidates.has(row.contentKey)) candidates.set(row.contentKey, []);
    candidates.get(row.contentKey).push(row);
  }

  const counts = new Map();
  for (const rows of candidates.values()) {
    if (rows.length < 2) continue;
    const matches = new Map();
    for (const row of rows) {
      const passage = parseJsonColumn(row.promptDocument, row.promptDocument);
      const answer = parseJsonColumn(row.modelAnswer, row.modelAnswer);
      const paragraphs = answer?.reorderParagraphs;
      if (!Number(row.hasContent) && !passage?.content?.length &&
          !(Array.isArray(paragraphs) && paragraphs.some((paragraph) => typeof paragraph?.text === 'string' && paragraph.text.trim()))) continue;

      const key = JSON.stringify([passage, answer], sortJsonKeys);
      if (!matches.has(key)) matches.set(key, []);
      matches.get(key).push(String(row.id));
    }
    for (const ids of matches.values()) {
      if (ids.length < 2) continue;
      for (const id of ids) counts.set(id, ids.length);
    }
  }
  return counts;
}

const createdTimestampSql = 'UNIX_TIMESTAMP(q.created_at)';

async function readMergedDatePage(queries, offset, pageSize, direction) {
  const keys = await Promise.all(queries.map((query) => query.clone()
    .select('q.id', 'sourceId').addSelect(createdTimestampSql, 'timestamp')
    .limit(offset + pageSize).getRawMany()));
  const order = direction === 'ASC' ? 1 : -1;
  const page = keys.flatMap((rows, source) => rows.map(({ sourceId, timestamp }) => ({
    source, sourceId: Number(sourceId), timestamp: Number(timestamp),
    id: Number(sourceId) + (source === 0 ? CORE_INHERITED_ID_OFFSET : 0),
  }))).sort((left, right) => order * (left.timestamp - right.timestamp || left.id - right.id))
    .slice(offset, offset + pageSize);

  const blocks = await Promise.all(queries.map((query, source) => {
    const ids = page.filter((key) => key.source === source).map(({ sourceId }) => sourceId);
    if (!ids.length) return [];
    return query.clone().andWhere('q.id IN (:...datePageIds)', { datePageIds: ids }).getRawMany();
  }));
  const rows = new Map(blocks.flat().map((row) => [Number(row.id), row]));
  return page.map(({ id }) => rows.get(id)).filter(Boolean);
}

async function readTrackRows(queries, limit, paging, dateDirection, compareRows) {
  const mergeByDate = dateDirection && queries.length > 1;
  if (!paging) {
    if (mergeByDate) return { rows: await readMergedDatePage(queries, 0, limit, dateDirection) };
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
  const pagination = { page, pageSize, total, totalPages };
  let offset = (page - 1) * pageSize;
  if (mergeByDate) {
    return { rows: total ? await readMergedDatePage(queries, offset, pageSize, dateDirection) : [], pagination };
  }
  if (compareRows && queries.length > 1) {
    const blocks = await Promise.all(queries.map((query) => query.limit(offset + pageSize).getRawMany()));
    return { rows: blocks.flat().sort(compareRows).slice(offset, offset + pageSize), pagination };
  }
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
  return { rows, pagination };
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

function selectTrackFields(query) {
  query.addSelect('q.core_link_draft', 'coreLinkDraft');
  if (sharedQuestionTable) query.addSelect('q.published_tracks', 'publishedTracks');
  else query.addSelect('q.core_inherited', 'coreInherited');
  return query.addSelect(questionInRecycleBin('academic'), 'academicRecycled')
    .addSelect(questionInRecycleBin('core'), 'coreRecycled');
}

function questionQuery(manager, includeTracks, includeId = true) {
  const query = selectQuestionFields(manager, questionFields);
  if (includeId) query.addSelect('q.id', 'id');
  if (includeTracks) return selectTrackFields(query);
  query.addSelect('q.core_link_draft', 'coreLinkDraft');
  return query;
}

function questionIdentity({ questionCode, skill, taskSlug }) {
  return JSON.stringify([questionCode.toLowerCase(), skill, taskSlug]);
}

async function resolveQuestionMembership(track, rows) {
  const pending = [];
  const memberships = rows.map((row) => {
    const { skill, taskSlug, publishedTracks, coreInherited, coreLinkDraft, academicRecycled, coreRecycled } = row;
    if (!supportsBothQuestionTracks(skill, taskSlug)) return { tracks: [track] };

    const membership = {};
    if (sharedQuestionTable) {
      membership.tracks = (VALID_TRACKS.has(publishedTracks) && !Number(coreLinkDraft) ? [publishedTracks] : [...VALID_TRACKS])
        .filter((target) => !Number(target === 'core' ? coreRecycled : academicRecycled));
    }
    if ((coreInherited || Number(coreLinkDraft)) && !Number(coreRecycled)) {
      membership.inheritedByCore = true;
      if (!sharedQuestionTable) membership.tracks = ['academic', 'core'];
      if (Number(coreLinkDraft)) membership.coreLinkDraft = true;
    }
    if (Number(coreRecycled)) membership.coreInRecycleBin = true;
    if (!membership.tracks) pending.push({ row, membership });
    return membership;
  });
  if (!pending.length) return memberships;

  const otherTrack = track === 'core' ? 'academic' : 'core';
  const source = await getDataSource(bankKey(otherTrack));
  const matches = await source.getRepository(Questions).createQueryBuilder('q')
    .select('q.question_code', 'questionCode')
    .addSelect('q.skill', 'skill')
    .addSelect('q.task_slug', 'taskSlug')
    .addSelect(questionInRecycleBin(otherTrack), 'recycled')
    .where('q.question_code IN (:...codes)', { codes: [...new Set(pending.map(({ row }) => row.questionCode))] })
    .getRawMany();
  const byIdentity = new Map(matches.map((question) => [questionIdentity(question), question]));
  for (const { row, membership } of pending) {
    const other = byIdentity.get(questionIdentity(row));
    membership.tracks = other && !Number(other.recycled) ? ['academic', 'core'] : [track];
    if (track === 'academic' && Number(other?.recycled)) membership.coreInRecycleBin = true;
  }
  return memberships;
}

async function filterByQuestionMembership(queries, track, linkStatus) {
  // Read membership fields only, so filtering can account for links across separate databases before paging.
  const blocks = await Promise.all(queries.map(async (query, sourceIndex) => {
    const rows = await selectTrackFields(query.clone()
      .select('q.id', 'sourceId')
      .addSelect('q.question_code', 'questionCode')
      .addSelect('q.skill', 'skill')
      .addSelect('q.task_slug', 'taskSlug'))
      .orderBy().getRawMany();
    return rows.map((row) => ({ ...row, sourceIndex }));
  }));
  const candidates = blocks.flat();
  const memberships = await resolveQuestionMembership(track, candidates);
  const linkedIdsBySource = queries.map(() => []);
  memberships.forEach(({ tracks }, index) => {
    if (tracks.length === 2) {
      const { sourceIndex, sourceId } = candidates[index];
      linkedIdsBySource[sourceIndex].push(sourceId);
    }
  });
  const linkedOnly = linkStatus === 'linked';
  for (const [index, query] of queries.entries()) {
    const linkedIds = linkedIdsBySource[index];
    if (linkedIds.length) {
      query.andWhere(linkedOnly ? 'q.id IN (:...linkedIds)' : 'q.id NOT IN (:...linkedIds)', { linkedIds });
    } else if (linkedOnly) {
      query.andWhere('1 = 0');
    }
  }
}

export function ensureQuestionBankTables() {
  questionSchemaReady ??= (async () => {
    await ensureTables('qAcad', ['questions', 'question_bank_tags', 'question_recycle_bin']);
    if (!sharedQuestionTable) await ensureTables('qCore', ['questions', 'question_bank_tags', 'question_recycle_bin']);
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
  duplicatesOnly = false,
  linkStatus,
  dateOrder,
  createdFrom,
  createdBefore,
  limit = 100,
  beforeId,
  paging,
}) {
  const safeTrack = VALID_TRACKS.has(track) ? track : 'academic';
  const includeCoreDraftLinks = includeInactive && status !== 'active';
  const dateDirection = dateOrder === 'oldest' ? 'ASC' : dateOrder === 'newest' ? 'DESC' : undefined;
  const duplicateCounts = includeTracks && duplicatesOnly
    ? await getDuplicateQuestionCounts(safeTrack, { skill, taskSlug }) : null;
  const duplicateIds = duplicateCounts ? [...duplicateCounts.keys()] : null;
  const queries = await trackQueries(safeTrack, (manager, id) => {
    const query = applyTaskScope(questionQuery(manager, includeTracks, false), { skill, taskSlug });
    if (includeTracks) query.addSelect(createdTimestampSql, 'createdTimestamp');
    if (!includeInactive || status === 'active') query.andWhere({ is_active: 1 });
    else if (status === 'inactive' || status === 'draft') {
      query.andWhere(safeTrack === 'core' ? '(q.is_active = 0 OR q.core_link_draft = 1)' : 'q.is_active = 0');
    }
    if (duplicateIds) {
      if (duplicateIds.length) query.andWhere(`${id} IN (:...duplicateIds)`, { duplicateIds });
      else query.andWhere('1 = 0');
    }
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
    if (createdFrom !== undefined) query.andWhere(`${createdTimestampSql} >= :createdFrom`, { createdFrom });
    if (createdBefore !== undefined) query.andWhere(`${createdTimestampSql} < :createdBefore`, { createdBefore });
    const cursor = Number(beforeId);
    if (Number.isSafeInteger(cursor) && cursor > 0) query.andWhere(`${id} < :cursor`, { cursor });
    return query;
  }, { includeCoreDraftLinks });
  if (includeTracks && linkStatus) {
    if (skill && taskSlug && !supportsBothQuestionTracks(skill, taskSlug)) {
      if (linkStatus === 'linked') {
        for (const query of queries) query.andWhere('1 = 0');
      }
    } else {
      await filterByQuestionMembership(queries, safeTrack, linkStatus);
    }
  }
  if (dateDirection) {
    for (const query of queries) query.orderBy(createdTimestampSql, dateDirection).addOrderBy('q.id', dateDirection);
  }
  const batchSize = Math.min(Math.max(Math.trunc(Number(limit) || 100), 1), 300);
  const { rows, pagination } = await readTrackRows(queries, batchSize, paging, dateDirection);
  const memberships = includeTracks ? await resolveQuestionMembership(safeTrack, rows) : [];

  const questions = rows.map(({
    publishedTracks: _publishedTracks, coreInherited: _coreInherited, coreLinkDraft,
    academicRecycled: _academicRecycled, coreRecycled: _coreRecycled, createdTimestamp, ...row
  }, index) => ({
    ...readQuestionContent(row, { track: safeTrack, includeTrackAnswers: includeTracks }),
    ...(createdTimestamp != null && { createdAt: new Date(Number(createdTimestamp) * 1000).toISOString() }),
    track: safeTrack,
    isPrediction: Boolean(row.isPrediction),
    isActive: Boolean(row.isActive) && !(safeTrack === 'core' && Number(coreLinkDraft)),
    ...(duplicateCounts && { duplicateCount: duplicateCounts.get(String(row.id)) }),
    ...memberships[index],
  }));
  return pagination ? { items: questions, ...pagination } : questions;
}

export async function listQuestionMediaReferences(purpose) {
  await ensureQuestionBankTables();
  const columns = Object.values(QUESTION_MEDIA_COLUMNS);
  const banks = sharedQuestionTable ? ['academic'] : [...VALID_TRACKS];
  const references = await Promise.all(banks.map(async (track) => {
    const source = await getDataSource(bankKey(track));
    return source.createQueryBuilder()
      .select(['q.media_asset_id AS mediaAssetId', ...columns.map((column) => `q.${column} AS ${column}`)])
      .from('questions', 'q')
      .where(['q.media_asset_id IS NOT NULL', ...columns.map((column) => `q.${column} IS NOT NULL`)].join(' OR '))
      .getRawMany();
  }));

  const assetKeys = new Set();
  const legacyIds = new Map(Object.entries(QUESTION_MEDIA_COLUMNS)
    .filter(([type]) => !purpose || type === purpose)
    .map(([type, column]) => [type, { column, ids: new Set() }]));
  for (const rows of references) {
    for (const row of rows) {
      for (const column of columns) {
        const key = libraryAssetKey(row[column]);
        if (key) assetKeys.add(key);
      }
      const id = Number(row.mediaAssetId);
      if (Number.isSafeInteger(id) && id > 0) {
        // A legacy ID applies to a media type only when that type has no explicit URL.
        for (const { column, ids } of legacyIds.values()) {
          if (!row[column]?.trim()) ids.add(id);
        }
      }
    }
  }
  return { assetKeys: [...assetKeys], legacyIds: [...legacyIds].map(([type, { ids }]) => [type, [...ids]]) };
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
        'q.title AS title', 'q.is_active AS isActive', 'q.core_link_draft AS coreLinkDraft', 'q.media_asset_id AS mediaAssetId',
        ...columns.map((column) => `q.${column} AS ${column}`),
      ])
      .from('questions', 'q')
      .where(`q.media_asset_id IN (:...assetIds) OR ${urlMatches.join(' OR ')}`, { assetIds, assetKeys })
      .orderBy('q.id', 'DESC');
    query.addSelect(questionInRecycleBin('academic'), 'academicRecycled');
    query.addSelect(questionInRecycleBin('core'), 'coreRecycled');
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
      const tracks = !row.coreInherited && !Number(row.coreLinkDraft) && VALID_TRACKS.has(published) ? [published] : VALID_TRACKS;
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
          const inherited = !sharedQuestionTable && (row.coreInherited || Number(row.coreLinkDraft));
          const questionId = inherited && target === 'core' ? Number(row.questionId) + CORE_INHERITED_ID_OFFSET : row.questionId;
          const inRecycleBin = Boolean(Number(target === 'core' ? row.coreRecycled : row.academicRecycled));
          const isActive = Boolean(row.isActive) && !inRecycleBin && !(target === 'core' && Number(row.coreLinkDraft));
          question.tracks.push({ id: target, questionId, isActive, inRecycleBin });
        }
      }
    }
  }

  return new Map([...attachments].map(([id, questions]) => [id, [...questions.values()]]));
}

function activePracticeQuery(manager, fields, skill, taskSlug) {
  return selectQuestionFields(manager, fields).where(scalarFields({ skill, task_slug: taskSlug, is_active: 1 }));
}

const practiceMediaKind = "CASE WHEN NULLIF(TRIM(q.video_url), '') IS NOT NULL THEN 'video' WHEN NULLIF(TRIM(q.image_url), '') IS NOT NULL THEN 'image' ELSE 'audio' END";

function practiceIndexQuery(manager, skill, taskSlug) {
  return activePracticeQuery(manager, practiceIndexFields, skill, taskSlug).addSelect(practiceMediaKind, 'mediaKind');
}

export async function listPracticeQuestionIndex({ track, skill, taskSlug }, references) {
  await ensureQuestionBankTables();
  const ids = references.map((reference) => parseQuestionReference(reference))
    .filter((reference) => reference && (!reference.taskKeys.length || reference.taskKeys.includes(`${skill}/${taskSlug}`)))
    .map(({ id }) => id);
  const queries = await trackQueries(track, (manager, id) => practiceIndexQuery(manager, skill, taskSlug)
    .andWhere(new Brackets((where) => {
      where.where('q.question_code IN (:...references)', { references });
      if (ids.length) where.orWhere(`${id} IN (:...ids)`, { ids });
    })));
  return (await Promise.all(queries.map((query) => query.getRawMany()))).flat();
}

function filterByQuestionCodes(query, codes, exclude = false) {
  if (codes.length) query.andWhere(exclude ? 'q.question_code NOT IN (:...codes)' : 'q.question_code IN (:...codes)', { codes });
  else if (!exclude) query.andWhere('1 = 0');
}

function orderByPracticeAppearance(sources, appeared) {
  const groups = new Map();
  for (const [id, count] of appeared) {
    if (!groups.has(count)) groups.set(count, []);
    groups.get(count).push(id);
  }
  return sources.map(({ query, inherited }) => {
    const id = inherited ? `q.id + ${CORE_INHERITED_ID_OFFSET}` : 'q.id';
    const clauses = [...groups].map(([count, ids]) => {
      const parameter = `appearanceIds${count}`;
      query.setParameter(parameter, ids);
      return `WHEN ${id} IN (:...${parameter}) THEN ${count}`;
    });
    return query.addSelect(`CASE ${clauses.join(' ')} ELSE 0 END`, 'appearanceOrder')
      .orderBy('appearanceOrder', 'DESC').addOrderBy('q.id', 'DESC');
  });
}

export async function listPracticeQuestionPage({ track, skill, taskSlug }, {
  page, pageSize, sort, difficulty, mediaKind, category, query, prediction, predictionMonth, reportedPredictionIds, taggedPredictionsOnly, bookmarkStatus,
  bookmarkCodes, appeared, practiceStatus, practicedCodes,
}) {
  await ensureQuestionBankTables();
  const parsed = query ? parseQuestionReference(query) : null;
  const exact = Boolean(parsed?.taskKeys.length);
  const matchesScope = parsed?.taskKeys.includes(`${skill}/${taskSlug}`);
  const displayPrefix = getQuestionReference({ id: 1, skill, taskSlug }).slice(0, -1).toLowerCase();
  const sources = await questionTrackQueries(track, (manager, id) => {
    const selection = practiceIndexQuery(manager, skill, taskSlug);
    if (difficulty) selection.andWhere('q.difficulty = :difficulty', { difficulty });
    if (mediaKind) selection.andWhere(`(${practiceMediaKind}) = :mediaKind`, { mediaKind });
    if (category) selection.andWhere('q.image_type = :category', { category });
    if (bookmarkStatus) filterByQuestionCodes(selection, bookmarkCodes, bookmarkStatus === 'unbookmarked');
    if (practiceStatus) {
      if (practicedCodes.length) {
        selection.andWhere(practiceStatus === 'not_practiced' ? 'q.question_code NOT IN (:...practicedCodes)' : 'q.question_code IN (:...practicedCodes)', { practicedCodes });
      } else if (practiceStatus === 'practiced') selection.andWhere('1 = 0');
    }
    if (taggedPredictionsOnly) selection.andWhere('q.is_prediction = 1');
    if (prediction) selection.andWhere(new Brackets((where) => {
      where.where("(q.is_prediction = 1 AND (NULLIF(TRIM(q.prediction_month), '') IS NULL OR LOWER(TRIM(q.prediction_month)) IN (:...monthTags)))",
        { monthTags: getPredictionMonthTags(predictionMonth) });
      if (reportedPredictionIds.length) where.orWhere(`${id} IN (:...reportedPredictionIds)`, { reportedPredictionIds });
    }));
    if (exact) {
      if (matchesScope && query === `${displayPrefix}${parsed.id}`) selection.andWhere(`${id} = :exactId`, { exactId: parsed.id });
      else selection.andWhere('1 = 0');
    } else if (query) {
      selection.andWhere(`(
        LOCATE(CAST(:searchText AS BINARY), CAST(LOWER(q.title) AS BINARY)) > 0
        OR LOCATE(CAST(:searchText AS BINARY), CAST(LOWER(q.question_code) AS BINARY)) > 0
        OR LOCATE(CAST(:searchText AS BINARY), CAST(LOWER(q.prompt_text) AS BINARY)) > 0
        OR LOCATE(:searchText, CONCAT(:displayPrefix, ${id})) > 0
      )`, { searchText: query, displayPrefix });
    }
    return selection;
  });
  if (sort === 'oldest') {
    sources.reverse();
    for (const { query: selection } of sources) selection.orderBy('q.id', 'ASC');
  }
  const sortByAppearance = sort === 'appeared' && appeared.length > 0;
  const ordered = sortByAppearance ? orderByPracticeAppearance(sources, appeared) : sources.map(({ query: selection }) => selection);
  const compareAppearance = sortByAppearance ? (left, right) => right.appearanceOrder - left.appearanceOrder || right.id - left.id : null;
  const { rows, pagination } = await readTrackRows(ordered, pageSize, { page, pageSize }, null, compareAppearance);
  return { rows: rows.map(({ appearanceOrder: _appearanceOrder, ...row }) => row), ...pagination };
}

export async function getPracticeQuestionPosition({ track, skill, taskSlug }, questionId) {
  const sources = await questionTrackQueries(track, (manager) => activePracticeQuery(manager, [], skill, taskSlug));
  const counts = await Promise.all(sources.map(({ query, inherited }) => query
    .select('COUNT(*)', 'total')
    .addSelect('SUM(q.id > :sourceId)', 'before')
    .setParameter('sourceId', Number(questionId) - (inherited ? CORE_INHERITED_ID_OFFSET : 0))
    .orderBy().getRawOne()));
  return {
    position: counts.reduce((total, row) => total + Number(row.before), 1),
    total: counts.reduce((total, row) => total + Number(row.total), 0),
  };
}

export async function listPracticeContent({ track, skill, taskSlug }, codes) {
  await ensureQuestionBankTables();
  const sources = await trackQueries(track, (manager) => activePracticeQuery(manager, ['questionCode', 'promptText'], skill, taskSlug)
    .andWhere('q.question_code IN (:...codes)', { codes }));
  return (await Promise.all(sources.map((source) => source.getRawMany()))).flat();
}

export async function listPracticeVocabularySources({ track, skill, taskSlug }) {
  await ensureQuestionBankTables();
  const fields = ['promptText', 'promptDocument', 'transcriptText', 'modelAnswer'];
  const sources = await trackQueries(track, (manager) => activePracticeQuery(manager, fields, skill, taskSlug));
  const rows = (await Promise.all(sources.map((source) => source.getRawMany()))).flat();
  return rows.map((row) => readQuestionContent(row, { track, skill, taskSlug }));
}

export async function listMockQuestionPool(track, { includePrediction = false } = {}) {
  await ensureQuestionBankTables();
  const queries = await trackQueries(track, (manager) =>
    selectQuestionFields(manager, ['skill', 'taskSlug', 'difficulty', ...(includePrediction ? ['isPrediction', 'predictionMonth'] : [])])
      .where('q.is_active = 1 AND q.difficulty IS NOT NULL'));
  return (await Promise.all(queries.map((query) => query.getRawMany()))).flat();
}

async function listMockQuestionFields(track, ids, fields) {
  if (!ids.length) return [];
  await ensureQuestionBankTables();
  const sources = await questionTrackQueries(track, (manager) =>
    selectQuestionFields(manager, fields).where('q.is_active = 1'));
  const rows = await Promise.all(sources.map(({ query, inherited }) => {
    const offset = inherited ? CORE_INHERITED_ID_OFFSET : 0;
    const sourceIds = ids.map((id) => id - offset).filter((id) => id > 0 && id < CORE_INHERITED_ID_OFFSET);
    return sourceIds.length ? query.andWhere('q.id IN (:...sourceIds)', { sourceIds }).getRawMany() : [];
  }));
  return rows.flat();
}

export function listMockQuestionPredictionFlags(track, ids) {
  return listMockQuestionFields(track, ids, ['isPrediction']);
}

export async function listMockQuestionDetails(track, ids) {
  const rows = await listMockQuestionFields(track, ids, [
    'questionCode', 'skill', 'taskSlug', 'title', 'difficulty', 'isPrediction', 'promptText', 'promptDocument',
    'transcriptText', 'audioUrl', 'imageUrl', 'videoUrl', 'modelAnswer',
  ]);
  return rows.map((row) => readQuestionContent(row, { track }));
}

export async function findActivePracticeQuestion({ track, skill, taskSlug, questionId, includeDetails = false }) {
  if (!questionId || questionId.length > 64 || taskSlug.length > 80) return null;

  await ensureQuestionBankTables();
  const parsed = includeDetails ? parseQuestionReference(questionId) : null;
  const id = parsed?.id ?? Number(questionId);
  const numeric = (parsed ? !parsed.taskKeys.length || parsed.taskKeys.includes(`${skill}/${taskSlug}`) : /^\d+$/.test(questionId)) &&
    id > 0 && id <= MAX_QUESTION_REFERENCE_ID;
  const fields = includeDetails ? questionFields : scoringQuestionFields;
  const sources = await questionTrackQueries(track, (manager) => activePracticeQuery(manager, fields, skill, taskSlug));
  const codeFilter = scalarFields({ question_code: questionId });
  const matches = (await Promise.all(sources.map(({ query, inherited }) => {
    // Resolve the public Core ID before filtering so MySQL can look up the stored primary key.
    const sourceId = inherited ? id - CORE_INHERITED_ID_OFFSET : id;
    if (!numeric || sourceId < 0 || sourceId >= CORE_INHERITED_ID_OFFSET) {
      return query.andWhere(codeFilter).limit(1).getRawMany();
    }
    return query.andWhere(new Brackets((where) => where.where(codeFilter).orWhere({ id: sourceId })))
      .limit(2).getRawMany();
  }))).flat();
  const match = matches.find((row) => row.questionCode.toLowerCase() === questionId.toLowerCase()) ?? matches[0];
  return match ? readQuestionContent(match, { track, skill, taskSlug }) : null;
}

export async function findPracticeRecordingQuestion({ track, skill, taskSlug, questionCode, recordedAt }) {
  if (!VALID_TRACKS.has(track) || !questionCode) return null;
  await ensureQuestionBankTables();
  const queries = await trackQueries(track, (manager) => applyTaskScope(
    selectQuestionFields(manager, ['title', 'questionCode']).where('q.question_code = :questionCode AND q.created_at <= :recordedAt',
      { questionCode, recordedAt }), { skill, taskSlug }), { includeCoreDraftLinks: true });
  const matches = (await Promise.all(queries.map((query) => query.limit(2).getRawMany()))).flat();
  return matches.length === 1 ? matches[0] : null;
}

function activeQuestionScopes(track, question) {
  if (!question?.isActive) return [];
  const published = sharedQuestionTable ? question.publishedTracks : track;
  const tracks = !question.coreInherited && VALID_TRACKS.has(published) ? [published] : VALID_TRACKS;
  return [...tracks].filter((target) => target === 'core'
    ? !Number(question.coreRecycled) && !Number(question.coreLinkDraft)
    : !Number(question.academicRecycled))
    .map((target) => ({ track: target, skill: question.skill, taskSlug: question.taskSlug }));
}

function inheritanceConflict(message) {
  return Object.assign(new Error(message), { statusCode: 409 });
}

export async function inheritAcademicQuestionsInCore(questionCodes, { draft = false } = {}) {
  const academic = await getDataSource('qAcad');
  return academic.transaction(async (manager) => {
    const query = manager.createQueryBuilder().select([
      'q.id AS id', 'q.question_code AS questionCode', 'q.skill AS skill', 'q.task_slug AS taskSlug', 'q.is_active AS isActive',
      'q.core_link_draft AS coreLinkDraft',
    ]).from('questions', 'q');
    query.addSelect(sharedQuestionTable ? 'q.published_tracks' : 'q.core_inherited', sharedQuestionTable ? 'publishedTracks' : 'coreInherited');
    query.addSelect(questionInRecycleBin('academic'), 'academicRecycled');
    query.addSelect(questionInRecycleBin('core'), 'coreRecycled');
    const questions = await query.where('q.question_code IN (:...questionCodes)', { questionCodes })
      .orderBy('q.id', 'ASC').setLock('pessimistic_write').getRawMany();
    if (questions.length !== questionCodes.length || questions.some((question) => (
      !question.isActive || Number(question.academicRecycled) || question.publishedTracks === 'core'
      || !supportsBothQuestionTracks(question.skill, question.taskSlug)
    ))) {
      throw inheritanceConflict('Select published PTE Academic questions from tasks available in PTE Core.');
    }
    if (questions.some(({ coreRecycled }) => Number(coreRecycled))) {
      throw inheritanceConflict('Restore the existing Core link from the Recycle Bin.');
    }

    if (!sharedQuestionTable) {
      const core = await getDataSource('qCore');
      const existing = await core.createQueryBuilder().select('q.id', 'id').from('questions', 'q')
        .where('q.question_code IN (:...questionCodes)', { questionCodes }).limit(1).getRawOne();
      if (existing) throw inheritanceConflict('A selected question code already has a separate PTE Core record.');
    }

    const pending = questions.filter(({ coreInherited, coreLinkDraft, publishedTracks }) => {
      if (Number(coreLinkDraft)) return !draft;
      return sharedQuestionTable ? publishedTracks === 'academic' : !coreInherited;
    });
    if (pending.length) {
      const membership = sharedQuestionTable ? { published_tracks: 'both' } : { core_inherited: 1 };
      await manager.createQueryBuilder().update('questions')
        .set(draft ? { core_link_draft: 1 } : { ...membership, core_link_draft: 0 })
        .where('id IN (:...ids)', { ids: pending.map(({ id }) => id) }).execute();
    }
    return {
      linked: pending.length,
      alreadyLinked: questions.length - pending.length,
      changes: draft ? [] : pending.map(({ skill, taskSlug }) => ({ track: 'core', skill, taskSlug })),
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
      const existing = await manager.createQueryBuilder().select('q.core_inherited', 'coreInherited')
        .addSelect('q.core_link_draft', 'coreLinkDraft').from('questions', 'q')
        .where('q.question_code = :code', { code }).setLock('pessimistic_write').getRawOne();
      if (existing?.coreInherited || Number(existing?.coreLinkDraft)) throw inheritanceConflict('Edit this inherited question in PTE Academic.');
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
  if (safeTrack === 'core' && Number(previous?.coreLinkDraft)) {
    throw inheritanceConflict('Edit this inherited question in PTE Academic.');
  }
  if (previous && Number(safeTrack === 'core' ? previous.coreRecycled : previous.academicRecycled)) {
    throw inheritanceConflict('Restore this question from the Recycle Bin before editing it.');
  }
  if (previous && (Number(previous.academicRecycled) || Number(previous.coreRecycled))
      && (previous.skill !== item.skill || previous.taskSlug !== item.taskSlug)) {
    throw inheritanceConflict('Resolve the Recycle Bin entry before changing this question’s task.');
  }
  if ((previous?.coreInherited || Number(previous?.coreLinkDraft)) && (previous.skill !== item.skill || previous.taskSlug !== item.taskSlug)) {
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
  if (sharedQuestionTable && publishToBoth && !Number(previous?.coreLinkDraft)) updateColumns.push('published_tracks');
  const result = await manager.createQueryBuilder().insert().into('questions')
    .values({
      question_code: questionCode, ...fields,
      ...(sharedQuestionTable && { published_tracks: publishToBoth ? 'both' : safeTrack }),
    })
    .orUpdate(updateColumns).updateEntity(false).execute();

  const saved = await byCode.getRawOne();
  if (!saved) return { id: result.raw.insertId, questionCode, track: safeTrack, changes: [] };

  const { publishedTracks, coreInherited, coreLinkDraft, academicRecycled, coreRecycled, ...question } = saved;
  const changedQuestion = !previous || previous.difficulty !== question.difficulty ||
    previous.title !== question.title || previous.modelAnswer !== question.modelAnswer ||
    previous.isPrediction !== question.isPrediction || previous.predictionMonth !== question.predictionMonth ||
    previous.imageType !== question.imageType ||
    previous.promptText !== question.promptText || previous.promptDocument !== question.promptDocument ||
    previous.transcriptText !== question.transcriptText ||
    previous.isActive !== question.isActive || previous.skill !== question.skill ||
    previous.taskSlug !== question.taskSlug || previous.publishedTracks !== publishedTracks ||
    previous.audioUrl !== question.audioUrl || previous.imageUrl !== question.imageUrl || previous.videoUrl !== question.videoUrl;
  const changes = changedQuestion
    ? [...activeQuestionScopes(safeTrack, previous), ...activeQuestionScopes(safeTrack, {
      ...question, publishedTracks, coreInherited, coreLinkDraft, academicRecycled, coreRecycled,
    })]
    : [];
  return {
    ...question,
    track: safeTrack,
    isPrediction: Boolean(question.isPrediction),
    isActive: Boolean(question.isActive),
    modelAnswer: parseJsonColumn(question.modelAnswer, null),
    promptDocument: parseJsonColumn(question.promptDocument, null),
    ...((coreInherited || Number(coreLinkDraft)) && { inheritedByCore: true, tracks: ['academic', 'core'] }),
    ...(Number(coreLinkDraft) && { coreLinkDraft: true }),
    ...(Number(coreRecycled) && { coreInRecycleBin: true }),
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

export async function getQuestionBankSummaryCounts() {
  await ensureQuestionBankTables();
  const counts = { academic: new Map(), core: new Map(), combined: new Map() };
  const seen = new Set();
  const entries = await Promise.all([...VALID_TRACKS].map(async (track) => {
    const queries = await trackQueries(track, (manager) => manager.createQueryBuilder().select([
      'question_code AS questionCode', 'skill', 'task_slug AS taskSlug',
    ]).from('questions', 'q').where('q.is_active = 1'));
    return [track, (await Promise.all(queries.map((query) => query.getRawMany()))).flat()];
  }));

  function increment(group, { skill, taskSlug }) {
    const key = `${skill}/${taskSlug}`;
    const row = counts[group].get(key) ?? { skill, taskSlug, total: 0 };
    row.total += 1;
    counts[group].set(key, row);
  }

  for (const [track, questions] of entries) {
    for (const question of questions) {
      increment(track, question);
      const key = questionIdentity(question);
      if (seen.has(key)) continue;
      seen.add(key);
      increment('combined', question);
    }
  }
  return Object.fromEntries(Object.entries(counts).map(([group, rows]) => [group, [...rows.values()]]));
}

export async function listActiveQuestionMetadata(track) {
  return readWithSchemaRecovery(async () => {
    const queries = await trackQueries(track, (manager) => manager.createQueryBuilder().select([
      'question_code AS questionCode', 'skill', 'task_slug AS taskSlug',
      'is_prediction AS isPrediction', 'created_at AS createdAt',
    ]).from('questions', 'q').where('q.is_active = 1'));
    return (await Promise.all(queries.map((query) => query.getRawMany()))).flat();
  }, ensureQuestionBankTables);
}
