import { randomUUID } from 'node:crypto';
import { getDataSource } from '../../config/database.js';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';

const managedPrefix = 'apex-mock-%';
export const newMockDraftCode = () => 'apex-mock-' + randomUUID();
export const isMockDraftCode = (code) => typeof code === 'string' && /^apex-mock-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(code);

let catalogReady;

async function catalogSource() {
  catalogReady ??= ensureTables('mockCatalog', ['mock_blueprints']).catch((error) => {
    catalogReady = undefined;
    throw error;
  });
  await catalogReady;
  return getDataSource('mockCatalog');
}

function managed(repository) {
  return repository.createQueryBuilder('m').where('m.blueprint_code LIKE :managedPrefix', { managedPrefix });
}

function inScope(query, { track, mode, skillSection }) {
  return query.andWhere('m.track = :track AND m.mode = :mode AND m.skill_section = :skillSection', { track, mode, skillSection });
}

function readDraft(row) {
  const { difficulty, questions, sections, revision } = parseJsonColumn(row.sections_json, {});
  const ordered = questions ?? sections?.flatMap(({ skill, tasks }) =>
    tasks.flatMap(({ taskSlug, questions }) => questions.map((question) => ({ ...question, skill, taskSlug })))) ?? [];
  return {
    blueprintCode: row.blueprint_code,
    track: row.track,
    mode: row.mode,
    skillSection: row.skill_section,
    title: row.title,
    durationMinutes: row.duration_minutes,
    questionCount: ordered.length,
    difficulty,
    questions: ordered,
    revision,
    displayOrder: row.display_order ?? 0,
    isPublished: Boolean(row.is_active),
    isManaged: true,
  };
}

const metadataFields = [
  'm.blueprint_code AS blueprintCode', 'm.track AS track', 'm.mode AS mode',
  'm.skill_section AS skillSection', 'm.display_order AS displayOrder',
];

export async function listMockDrafts() {
  const source = await catalogSource();
  const rows = await managed(source.getRepository('mock_blueprints')).select([
    ...metadataFields, 'm.title AS title', 'm.duration_minutes AS durationMinutes',
    'm.question_count AS questionCount', 'm.is_active AS isPublished',
    "JSON_UNQUOTE(JSON_EXTRACT(m.sections_json, '$.difficulty')) AS difficulty",
    "JSON_UNQUOTE(JSON_EXTRACT(m.sections_json, '$.revision')) AS revision",
    "JSON_UNQUOTE(JSON_EXTRACT(m.published_json, '$.revision')) AS publishedRevision",
    "JSON_UNQUOTE(JSON_EXTRACT(m.published_json, '$.title')) AS publishedTitle",
    "JSON_UNQUOTE(JSON_EXTRACT(m.published_json, '$.difficulty')) AS publishedDifficulty",
    "JSON_UNQUOTE(JSON_EXTRACT(m.published_json, '$.questionCount')) AS publishedQuestionCount",
  ]).orderBy('m.is_active', 'DESC').addOrderBy('m.display_order', 'ASC').addOrderBy('m.id', 'DESC').getRawMany();
  return rows.map((row) => ({ ...row, isManaged: true, isPublished: Boolean(row.isPublished) }));
}

export async function listPublishedMocks(track) {
  const source = await catalogSource();
  const query = managed(source.getRepository('mock_blueprints')).select([
    ...metadataFields,
    ...['title', 'questionCount', 'durationMinutes', 'difficulty', 'version'].map((key) =>
      `JSON_UNQUOTE(JSON_EXTRACT(m.published_json, '$.${key}')) AS ${key}`),
  ]).andWhere('m.is_active = 1 AND m.published_json IS NOT NULL AND m.track = :track', { track })
    .orderBy('m.display_order', 'ASC').addOrderBy('m.id', 'ASC');
  const rows = await query.getRawMany();
  return rows.map((row) => ({ ...row, questionCount: Number(row.questionCount), durationMinutes: Number(row.durationMinutes) }));
}

export async function getPublishedMock(code) {
  const source = await catalogSource();
  const row = await managed(source.getRepository('mock_blueprints'))
    .andWhere('m.blueprint_code = :code AND m.is_active = 1', { code }).getOne();
  return row ? parseJsonColumn(row.published_json) : null;
}

export async function getMockDraft(code) {
  const source = await catalogSource();
  const row = await managed(source.getRepository('mock_blueprints')).andWhere('m.blueprint_code = :code', { code }).getOne();
  if (!row) return null;
  return { ...readDraft(row), publishedRevision: parseJsonColumn(row.published_json)?.revision ?? null };
}

export async function saveMockDraft({ blueprintCode, track, mode, skillSection, title, difficulty, questions, durationMinutes, revision }) {
  const repository = (await catalogSource()).getRepository('mock_blueprints');
  const next = scalarFields({
    blueprint_code: blueprintCode, track, mode, title, skill_section: skillSection,
    question_count: questions.length, duration_minutes: durationMinutes,
    sections_json: serializeJsonParam({ difficulty, questions, revision: revision + 1 }),
  });
  if (revision === 0) {
    try {
      await repository.insert({ ...next, is_active: 0 });
      return readDraft(next);
    } catch (error) {
      if ((error.driverError?.code ?? error.code) !== 'ER_DUP_ENTRY') throw error;
    }
  }
  const current = await inScope(managed(repository), { track, mode, skillSection })
    .andWhere('m.blueprint_code = :blueprintCode', { blueprintCode }).getOne();
  if (!current) return null;
  const publishedRevision = current.is_active ? parseJsonColumn(current.published_json)?.revision ?? null : null;
  if (current.title === title && current.duration_minutes === durationMinutes && current.sections_json === next.sections_json) {
    return { ...readDraft(current), publishedRevision };
  }
  if (readDraft(current).revision !== revision) return null;
  const update = await repository.createQueryBuilder().update().set(next)
    .where('blueprint_code = :blueprintCode AND sections_json = :previous', { blueprintCode, previous: current.sections_json }).execute();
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
      await repository.update(row.id, { is_active: 0, display_order: 0 });
      const rest = scope.filter((item) => item.id !== row.id && item.is_active)
        .sort((a, b) => a.display_order - b.display_order || a.id - b.id);
      for (const [index, item] of rest.entries()) {
        if (item.display_order !== index + 1) await repository.update(item.id, { display_order: index + 1 });
      }
      return { ...readDraft(row), isPublished: false, displayOrder: 0, publishedRevision: null };
    }
    const previous = parseJsonColumn(row.published_json);
    if (row.is_active && previous?.revision === draft.revision) return { ...readDraft(row), publishedRevision: draft.revision };
    const displayOrder = row.is_active ? row.display_order : Math.max(0, ...scope.map(({ display_order }) => display_order)) + 1;
    const published = { ...draft, questions, version: randomUUID(), questionCount: questions.length };
    await repository.update(row.id, { is_active: 1, display_order: displayOrder, published_json: serializeJsonParam(published) });
    return { ...readDraft(row), isPublished: true, displayOrder, publishedRevision: draft.revision };
  });
}

export async function reorderPublishedMocks(scope, codes) {
  const source = await catalogSource();
  return source.transaction(async (manager) => {
    const repository = manager.getRepository('mock_blueprints');
    const rows = await inScope(managed(repository), scope).andWhere('m.is_active = 1')
      .orderBy('m.id', 'ASC').setLock('pessimistic_write').getMany();
    const ids = new Map(rows.map(({ blueprint_code, id }) => [blueprint_code, id]));
    if (ids.size !== codes.length || !codes.every((code) => ids.has(code))) return false;
    for (const [index, code] of codes.entries()) await repository.update(ids.get(code), { display_order: index + 1 });
    return true;
  });
}
