import { questionTrackQueries } from '../questionBankStorage.js';
import { supportsBothQuestionTracks } from '../questionTracks.js';

function archiveSources(track, { skill, taskSlug }) {
  return questionTrackQueries(track, (manager) => manager.createQueryBuilder().select('q.*').from('questions', 'q')
    .where('q.skill = :skill AND q.task_slug = :taskSlug', { skill, taskSlug }), { includeCoreDraftLinks: true });
}

async function childrenByQuestion(manager, table, ids) {
  const rows = await manager.createQueryBuilder().select('item.*').from(table, 'item')
    .where('item.question_id IN (:...ids)', { ids }).orderBy('item.id', 'ASC').getRawMany();
  const grouped = new Map();
  for (const row of rows) {
    const id = Number(row.question_id);
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id).push(row);
  }
  return grouped;
}

async function readArchiveQuestions(source, records, { includeRecycleEntries = false } = {}) {
  if (!records.length) return [];
  const { manager, track, inherited, sourceBank } = source;
  const ids = records.map(({ id }) => id);
  const [tags, recycleEntries] = await Promise.all([
    childrenByQuestion(manager, 'question_bank_tags', ids),
    includeRecycleEntries ? childrenByQuestion(manager, 'question_recycle_bin', ids) : null,
  ]);
  return records.map((record) => ({
    record, track, inherited, sourceBank,
    tags: tags.get(Number(record.id)) ?? [],
    recycleEntries: recycleEntries?.get(Number(record.id)) ?? [],
  }));
}

async function findCounterparts(sources, records) {
  const codes = [...new Set(records.map(({ question_code }) => question_code).filter(Boolean))];
  if (!codes.length) return [];
  const candidates = await Promise.all(sources.map(async (source) => {
    const records = await source.query.clone().select('q.*')
      .andWhere('q.question_code IN (:...codes)', { codes }).getRawMany();
    return readArchiveQuestions(source, records);
  }));
  return candidates.flat();
}

export async function* iterateQuestionExportBatches(scope, signal) {
  const { track, skill, taskSlug } = scope;
  const otherTrack = track === 'core' ? 'academic' : 'core';
  const [sources, otherSources] = await Promise.all([
    archiveSources(track, scope),
    supportsBothQuestionTracks(skill, taskSlug) ? archiveSources(otherTrack, scope) : [],
  ]);
  const maxima = await Promise.all(sources.map(({ query }) => query.clone().select('MAX(q.id)', 'maxId').orderBy().getRawOne()));

  for (const [index, source] of sources.entries()) {
    const maxId = maxima[index].maxId;
    if (maxId == null) continue;
    // Keep the stored ID in the payload. The inherited display ID is computed separately.
    const bounded = source.query.clone().select('q.*').andWhere('q.id <= :maxId', { maxId });
    let beforeId;
    while (true) {
      signal.throwIfAborted();
      const page = bounded.clone().limit(100);
      if (beforeId !== undefined) page.andWhere('q.id < :beforeId', { beforeId });
      const records = await page.getRawMany();
      if (!records.length) break;
      const [questions, counterparts] = await Promise.all([
        readArchiveQuestions(source, records, { includeRecycleEntries: true }),
        otherSources.length ? findCounterparts(otherSources, records) : [],
      ]);
      yield { questions, counterparts };
      beforeId = records.at(-1).id;
    }
  }
}
