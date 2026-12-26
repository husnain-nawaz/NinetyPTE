import { randomUUID } from 'node:crypto';
import { getDataSource } from '../../config/database.js';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';

const draftPrefix = 'apex-mock-';
export const newMockDraftCode = () => draftPrefix + randomUUID();
export const isMockDraftCode = (code) => /^apex-mock-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(code);

let catalogReady;

async function draftRepository() {
  catalogReady ??= ensureTables('mockCatalog', ['mock_blueprints']).catch((error) => {
    catalogReady = undefined;
    throw error;
  });
  await catalogReady;
  return (await getDataSource('mockCatalog')).getRepository('mock_blueprints');
}

function draftQuery(repository) {
  return repository.createQueryBuilder()
    .where('is_active = 0 AND blueprint_code LIKE :prefix', { prefix: draftPrefix + '%' });
}

function readDraft(row) {
  const { difficulty, sections, revision } = parseJsonColumn(row.sections_json, {});
  return {
    blueprintCode: row.blueprint_code,
    track: row.track,
    mode: row.mode,
    skillSection: row.skill_section,
    title: row.title,
    durationMinutes: row.duration_minutes,
    questionCount: row.question_count,
    difficulty,
    sections,
    revision,
    isDraft: true,
  };
}

export async function listMockDrafts() {
  const repository = await draftRepository();
  return draftQuery(repository).select([
    'blueprint_code AS blueprintCode', 'track', 'mode', 'skill_section AS skillSection', 'title',
    'duration_minutes AS durationMinutes', 'question_count AS questionCount',
    "JSON_UNQUOTE(JSON_EXTRACT(sections_json, '$.difficulty')) AS difficulty",
  ]).orderBy('id', 'DESC').getRawMany().then((rows) => rows.map((row) => ({ ...row, isDraft: true })));
}

export async function getMockDraft(code) {
  const repository = await draftRepository();
  const row = await draftQuery(repository).andWhere('blueprint_code = :code', { code }).getOne();
  return row ? readDraft(row) : null;
}

export async function saveMockDraft({ blueprintCode, track, mode, title, difficulty, sections, revision, plan }) {
  const repository = await draftRepository();
  const next = scalarFields({
    blueprint_code: blueprintCode, track, mode, title,
    skill_section: 'all', is_active: 0,
    question_count: plan.questionCount, duration_minutes: plan.durationMinutes,
    sections_json: serializeJsonParam({ difficulty, sections, revision: revision + 1 }),
  });
  if (revision === 0) {
    try {
      await repository.insert(next);
      return readDraft(next);
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
    }
  }

  const current = await draftQuery(repository).andWhere('blueprint_code = :blueprintCode', { blueprintCode }).getOne();
  if (!current || current.track !== track || current.mode !== mode) return null;
  if (current.title === title && current.sections_json === next.sections_json) return readDraft(current);
  if (readDraft(current).revision !== revision) return null;

  const update = await repository.createQueryBuilder().update().set(next)
    .where('blueprint_code = :blueprintCode AND is_active = 0 AND sections_json = :previous', {
      blueprintCode, previous: current.sections_json,
    }).execute();
  return update.affected === 1 ? readDraft(next) : null;
}
