import { randomUUID } from 'node:crypto';
import { getDataSource } from '../../config/database.js';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { compareMockCatalogPosition, mergeMockCatalogOrder, sameMockCatalogOrder } from '../../shared/mockCatalogOrder.js';
import { MOCK_CATALOG_KINDS } from '../../shared/mockCatalogKinds.js';
import { getMockTiming, orderFullMockQuestions } from '../../shared/mockTestTiming.js';
import { retireMockSamples } from './retireMockSamples.js';

const managedPrefix = 'apex-mock-%';
export const newMockDraftCode = () => 'apex-mock-' + randomUUID();
export const isMockDraftCode = (code) => typeof code === 'string' && /^apex-mock-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(code);

let catalogReady;

export function catalogSource() {
  catalogReady ??= (async () => {
    await ensureTables('mockCatalog', ['mock_blueprints']);
    const source = await getDataSource('mockCatalog');
    await retireMockSamples(source);
    return source;
  })().catch((error) => {
    catalogReady = undefined;
    throw error;
  });
  return catalogReady;
}

function managed(repository) {
  return repository.createQueryBuilder('m').where('m.blueprint_code LIKE :managedPrefix AND m.archived_at IS NULL', { managedPrefix });
}

function inScope(query, { track, mode, skillSection }) {
  return query.andWhere('m.track = :track AND m.mode = :mode AND m.skill_section = :skillSection', { track, mode, skillSection });
}

function orderedScope(rows) {
  return rows.sort((left, right) => compareMockCatalogPosition(left, right) || left.id - right.id);
}

async function savePositions(repository, rows, codes) {
  const byCode = new Map(rows.map((row) => [row.blueprint_code, row]));
  for (const [index, code] of codes.entries()) {
    const row = byCode.get(code);
    if (row.display_order !== index + 1) {
      await repository.update(row.id, { display_order: index + 1 });
      row.display_order = index + 1;
    }
  }
}

function readDraft(row) {
  const { difficulty, questions, sections, revision, catalogKind, generationPreset, difficultyMix } = parseJsonColumn(row.sections_json, {});
  const ordered = questions ?? sections?.flatMap(({ skill, tasks }) =>
    tasks.flatMap(({ taskSlug, questions }) => questions.map((question) => ({ ...question, skill, taskSlug })))) ?? [];
  return {
    blueprintCode: row.blueprint_code,
    catalogId: row.id,
    track: row.track,
    mode: row.mode,
    skillSection: row.skill_section,
    title: row.title,
    durationMinutes: row.duration_minutes,
    questionCount: ordered.length,
    difficulty,
    ...(generationPreset !== undefined && { generationPreset, difficultyMix }),
    catalogKind: normalizeCatalogKind(catalogKind),
    questions: ordered,
    revision,
    displayOrder: row.display_order ?? 0,
    isPublished: Boolean(row.is_active),
    isManaged: true,
  };
}

const normalizeCatalogKind = (kind) => Object.hasOwn(MOCK_CATALOG_KINDS, kind) ? kind : 'preset';

const metadataFields = [
  'm.blueprint_code AS blueprintCode', 'm.track AS track', 'm.mode AS mode',
  'm.skill_section AS skillSection', 'm.display_order AS displayOrder',
];

export async function listMockDrafts(track) {
  const source = await catalogSource();
  const query = managed(source.getRepository('mock_blueprints')).select([
    ...metadataFields, 'm.id AS catalogId', 'm.title AS title', 'm.duration_minutes AS durationMinutes',
    'm.question_count AS questionCount', 'm.is_active AS isPublished',
    "JSON_UNQUOTE(JSON_EXTRACT(m.sections_json, '$.difficulty')) AS difficulty",
    "JSON_UNQUOTE(JSON_EXTRACT(m.sections_json, '$.revision')) AS revision",
    "JSON_UNQUOTE(JSON_EXTRACT(m.sections_json, '$.catalogKind')) AS catalogKind",
    "JSON_UNQUOTE(JSON_EXTRACT(m.published_json, '$.revision')) AS publishedRevision",
    "JSON_UNQUOTE(JSON_EXTRACT(m.published_json, '$.title')) AS publishedTitle",
    "JSON_UNQUOTE(JSON_EXTRACT(m.published_json, '$.difficulty')) AS publishedDifficulty",
    "JSON_UNQUOTE(JSON_EXTRACT(m.published_json, '$.questionCount')) AS publishedQuestionCount",
    "JSON_UNQUOTE(JSON_EXTRACT(m.published_json, '$.durationMinutes')) AS publishedDurationMinutes",
    "JSON_UNQUOTE(JSON_EXTRACT(m.published_json, '$.catalogKind')) AS publishedCatalogKind",
  ]).orderBy('CASE WHEN m.display_order = 0 THEN 1 ELSE 0 END', 'ASC')
    .addOrderBy('m.display_order', 'ASC').addOrderBy('m.id', 'ASC');
  if (track) query.andWhere('m.track = :track', { track });
  const rows = await query.getRawMany();
  return rows.map((row) => ({ ...row, catalogKind: normalizeCatalogKind(row.catalogKind), isManaged: true, isPublished: Boolean(row.isPublished) }));
}

function publishedMockQuery(source, track) {
  return managed(source.getRepository('mock_blueprints'))
    .andWhere('m.is_active = 1 AND m.published_json IS NOT NULL AND m.track = :track', { track });
}

export async function listPublishedMockProgress(track) {
  await catalogSource();
  return readWithSchemaRecovery(async () => publishedMockQuery(await getDataSource('mockCatalog'), track)
    .select(['m.blueprint_code AS blueprintCode', 'm.mode AS mode']).getRawMany(), catalogSource);
}

export async function listPublishedMocks(track) {
  const query = publishedMockQuery(await catalogSource(), track).select([
    ...metadataFields,
    ...['title', 'questionCount', 'durationMinutes', 'difficulty', 'version', 'catalogKind'].map((key) =>
      `JSON_UNQUOTE(JSON_EXTRACT(m.published_json, '$.${key}')) AS ${key}`),
    "JSON_EXTRACT(m.published_json, '$.timing.parts') AS timingParts",
  ])
    .orderBy('CASE WHEN m.display_order = 0 THEN 1 ELSE 0 END', 'ASC').addOrderBy('m.display_order', 'ASC').addOrderBy('m.id', 'ASC');
  const rows = await query.getRawMany();
  return rows.map(({ timingParts, ...row }) => ({ ...row, catalogKind: normalizeCatalogKind(row.catalogKind),
    questionCount: Number(row.questionCount), durationMinutes: Number(row.durationMinutes),
    parts: (parseJsonColumn(timingParts) ?? []).map(({ label, start, end, minutes }) => ({ label, questions: end - start, minutes })),
  }));
}

export async function getPublishedMock(code) {
  const source = await catalogSource();
  const row = await managed(source.getRepository('mock_blueprints'))
    .select('m.published_json')
    .andWhere('m.blueprint_code = :code AND m.is_active = 1', { code }).getOne();
  return row ? parseJsonColumn(row.published_json) : null;
}

export async function lockPublishedMockVersion(manager, code, version) {
  // TypeORM's MySQL driver emits FOR SHARE on MariaDB. Use the shared lock both
  // engines support so concurrent starts can proceed while publication waits.
  const [row] = await manager.query(`SELECT JSON_UNQUOTE(JSON_EXTRACT(published_json, '$.version')) AS version
    FROM mock_blueprints
    WHERE blueprint_code = ? AND blueprint_code LIKE ? AND archived_at IS NULL AND is_active = 1
    LOCK IN SHARE MODE`, [code, managedPrefix]);
  if (!row || row.version !== version) {
    throw Object.assign(new Error('This mock changed. Refresh the catalog before starting.'), { statusCode: 409 });
  }
}

export async function withPublishedMockVersion(code, version, action) {
  const source = await catalogSource();
  return source.transaction(async (manager) => {
    await lockPublishedMockVersion(manager, code, version);
    return action();
  });
}

export async function getMockDraft(code) {
  const source = await catalogSource();
  const row = await managed(source.getRepository('mock_blueprints')).andWhere('m.blueprint_code = :code', { code }).getOne();
  if (!row) return null;
  return { ...readDraft(row), publishedRevision: parseJsonColumn(row.published_json)?.revision ?? null };
}

function draftFields({
  blueprintCode, track, mode, skillSection, title, difficulty, catalogKind, questions, durationMinutes, generationPreset, difficultyMix,
}, revision) {
  return scalarFields({
    blueprint_code: blueprintCode, track, mode, title, skill_section: skillSection,
    question_count: questions.length, duration_minutes: durationMinutes,
    sections_json: serializeJsonParam({ difficulty, catalogKind: normalizeCatalogKind(catalogKind), questions, revision, generationPreset, difficultyMix }),
  });
}

function buildPublishedMock(draft, questions) {
  const ordered = draft.mode === 'full' ? orderFullMockQuestions(questions) : questions;
  const timing = getMockTiming(draft.track, draft.mode, ordered);
  return { ...draft, questions: ordered, timing, durationMinutes: timing.durationMinutes, version: randomUUID(), questionCount: ordered.length };
}

export async function archiveMockDraft(code, { revision, published, publishedRevision, canPublish }) {
  const source = await catalogSource();
  return source.transaction(async (manager) => {
    const repository = manager.getRepository('mock_blueprints');
    const row = await repository.findOne({ where: { blueprint_code: code }, lock: { mode: 'pessimistic_write' } });
    if (!row) return 'missing';
    if (row.archived_at) return 'archived';
    if (row.is_active && !canPublish) return 'forbidden';
    if (readDraft(row).revision !== revision || Boolean(row.is_active) !== published ||
        (published && parseJsonColumn(row.published_json)?.revision !== publishedRevision)) return 'changed';
    await repository.update(row.id, { archived_at: () => 'UTC_TIMESTAMP()', is_active: 0 });
    return 'archived';
  });
}

export async function saveMockDraft(draft) {
  const { blueprintCode, track, mode, skillSection, title, durationMinutes, revision } = draft;
  const repository = (await catalogSource()).getRepository('mock_blueprints');
  let next = draftFields(draft, revision + 1);
  if (revision === 0) {
    try {
      const inserted = await repository.insert({ ...next, is_active: 0 });
      return readDraft({ ...next, id: inserted.raw.insertId });
    } catch (error) {
      if ((error.driverError?.code ?? error.code) !== 'ER_DUP_ENTRY') throw error;
    }
  }
  const current = await inScope(managed(repository), { track, mode, skillSection })
    .andWhere('m.blueprint_code = :blueprintCode', { blueprintCode }).getOne();
  if (!current) return null;
  const saved = readDraft(current);
  if (draft.generationPreset === undefined && saved.generationPreset !== undefined && draft.difficulty === saved.difficulty) {
    next = draftFields({ ...draft, generationPreset: saved.generationPreset, difficultyMix: saved.difficultyMix }, revision + 1);
  }
  const publishedRevision = current.is_active ? parseJsonColumn(current.published_json)?.revision ?? null : null;
  if (current.title === title && current.duration_minutes === durationMinutes && current.sections_json === next.sections_json) {
    return { ...readDraft(current), publishedRevision };
  }
  if (saved.revision !== revision) return null;
  const update = await repository.createQueryBuilder().update().set(next)
    .where('blueprint_code = :blueprintCode AND archived_at IS NULL AND sections_json = :previous', { blueprintCode, previous: current.sections_json }).execute();
  return update.affected === 1 ? { ...readDraft({ ...current, ...next }), publishedRevision } : null;
}

export async function setMockPublication(draft, questions) {
  const source = await catalogSource();
  return source.transaction(async (manager) => {
    const repository = manager.getRepository('mock_blueprints');
    const scope = await inScope(managed(repository), draft).orderBy('m.id', 'ASC').setLock('pessimistic_write').getMany();
    const row = scope.find((item) => item.blueprint_code === draft.blueprintCode);
    if (!row || readDraft(row).revision !== draft.revision) return null;
    if (!questions) {
      await repository.update(row.id, { is_active: 0 });
      return { ...readDraft(row), isPublished: false, publishedRevision: null };
    }
    const previous = parseJsonColumn(row.published_json);
    if (row.is_active && previous?.revision === draft.revision) return { ...readDraft(row), publishedRevision: draft.revision };
    if (row.display_order === 0) {
      await savePositions(repository, scope, orderedScope(scope).map(({ blueprint_code }) => blueprint_code));
    }
    const published = buildPublishedMock(draft, questions);
    await repository.update(row.id, { is_active: 1, published_json: serializeJsonParam(published), duration_minutes: published.durationMinutes });
    return { ...readDraft({ ...row, duration_minutes: published.durationMinutes }), isPublished: true, publishedRevision: draft.revision };
  });
}

export async function reorderMockCatalog(scope, codes, previousCodes) {
  const source = await catalogSource();
  return source.transaction(async (manager) => {
    const repository = manager.getRepository('mock_blueprints');
    const rows = await inScope(managed(repository), scope)
      .orderBy('m.id', 'ASC').setLock('pessimistic_write').getMany();
    const ordered = orderedScope(rows);
    const current = ordered.map(({ blueprint_code }) => blueprint_code);
    if (!previousCodes) {
      // Older clients sent only the published entries.
      const published = new Set(ordered.filter(({ is_active }) => is_active).map(({ blueprint_code }) => blueprint_code));
      if (published.size !== codes.length || !codes.every((code) => published.has(code))) return false;
      await savePositions(repository, rows, mergeMockCatalogOrder(current, codes));
      return true;
    }
    if (sameMockCatalogOrder(current, codes)) return true;
    if (!sameMockCatalogOrder(current, previousCodes) || current.length !== codes.length) return false;
    const updated = mergeMockCatalogOrder(current, codes);
    if (!updated) return false;
    await savePositions(repository, rows, updated);
    return true;
  });
}
