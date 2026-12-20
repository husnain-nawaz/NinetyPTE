import { getDataSource } from '../../config/database.js';
import { CORE_INHERITED_ID_OFFSET, MAX_QUESTION_REFERENCE_ID } from '../../shared/questionReference.js';
import { bankKey, questionInRecycleBin, restrictQuestionTasksToTrack, sharedQuestionTable, visibleInTrack } from './questionBankStorage.js';
import { getRequiredQuestionTrack, supportsBothQuestionTracks } from './questionTracks.js';

const BIN = 'question_recycle_bin';

function removalConflict(message) {
  return Object.assign(new Error(message), { statusCode: 409 });
}

function questionForRecycle(manager) {
  return manager.createQueryBuilder().select([
    'q.id AS id', 'q.question_code AS questionCode', 'q.skill AS skill', 'q.task_slug AS taskSlug', 'q.is_active AS isActive',
    'q.core_inherited AS coreInherited', 'q.published_tracks AS publishedTracks', 'q.core_link_draft AS coreLinkDraft',
  ]).from('questions', 'q');
}

function trackChange(track, { isActive, coreLinkDraft, skill, taskSlug }) {
  return isActive && !(track === 'core' && Number(coreLinkDraft)) ? [{ track, skill, taskSlug }] : [];
}

function visibleQuestion(manager, track) {
  return visibleInTrack(questionForRecycle(manager), track, { includeCoreDraftLinks: true });
}

async function findQuestionInTrack(manager, track, ref, lock = false) {
  const query = visibleQuestion(manager, track);
  if (lock) query.setLock('pessimistic_write');
  if (/^[0-9]+$/.test(ref)) {
    const byId = await query.clone().andWhere('q.id = :id', { id: Number(ref) }).getRawOne();
    if (byId) return byId;
  }
  return query.andWhere('q.question_code = :ref', { ref }).getRawOne();
}

function academicQuestionByCode(manager, code) {
  return questionForRecycle(manager)
    .addSelect(questionInRecycleBin('academic'), 'academicRecycled')
    .addSelect(questionInRecycleBin('core'), 'coreRecycled')
    .where('q.question_code = :code', { code }).setLock('pessimistic_write').getRawOne();
}

function sameQuestion(source, target) {
  return source && target && source.questionCode.toLowerCase() === target.questionCode.toLowerCase()
    && source.skill === target.skill && source.taskSlug === target.taskSlug;
}

function recycledEntryForTrack(manager, track, questionId) {
  return manager.createQueryBuilder().select('bin.id', 'id').from(BIN, 'bin')
    .where('bin.question_id = :questionId AND bin.track = :track', { questionId, track })
    .setLock('pessimistic_write').getRawOne();
}

async function archiveQuestion(manager, track, kind, question) {
  if (await recycledEntryForTrack(manager, track, question.id)) return null;
  await manager.createQueryBuilder().insert().into(BIN)
    .values({ question_id: question.id, track, kind }).updateEntity(false).execute();
  return { kind, changes: trackChange(track, question) };
}

export async function recycleQuestionInTrack(track, idOrCode) {
  const ref = String(idOrCode);
  const source = await getDataSource(bankKey(track));
  const unlinkFirst = () => removalConflict('Unlink this question from PTE Core before deleting it.');
  if (!sharedQuestionTable && track === 'core') {
    if (/^[0-9]+$/.test(ref) && Number(ref) >= CORE_INHERITED_ID_OFFSET && Number(ref) <= MAX_QUESTION_REFERENCE_ID) {
      throw unlinkFirst();
    }
    const candidate = await findQuestionInTrack(source.manager, 'core', ref);
    const academic = await getDataSource('qAcad');
    return academic.transaction(async (manager) => {
      const other = await academicQuestionByCode(manager, candidate?.questionCode ?? ref);
      if (!candidate) {
        if ((other?.coreInherited || Number(other?.coreLinkDraft)) && supportsBothQuestionTracks(other.skill, other.taskSlug)
            && !Number(other.coreRecycled) && !Number(other.academicRecycled)) throw unlinkFirst();
        return null;
      }
      return source.transaction(async (coreManager) => {
        const question = await findQuestionInTrack(coreManager, 'core', String(candidate.id), true);
        if (!sameQuestion(question, candidate)) return null;
        if (supportsBothQuestionTracks(question.skill, question.taskSlug)
            && sameQuestion(other, question) && !Number(other.academicRecycled)) throw unlinkFirst();
        return archiveQuestion(coreManager, track, 'deleted', question);
      });
    });
  }

  return source.transaction(async (manager) => {
    const question = await findQuestionInTrack(manager, track, ref, true);
    if (!question) return null;
    if (!supportsBothQuestionTracks(question.skill, question.taskSlug)) return archiveQuestion(manager, track, 'deleted', question);
    if (sharedQuestionTable) {
      const otherTrack = track === 'core' ? 'academic' : 'core';
      if ((!question.publishedTracks || question.publishedTracks === 'both' || Number(question.coreLinkDraft)) &&
          !await recycledEntryForTrack(manager, otherTrack, question.id)) throw unlinkFirst();
    } else {
      if ((question.coreInherited || Number(question.coreLinkDraft)) &&
          !await recycledEntryForTrack(manager, 'core', question.id)) throw unlinkFirst();
      const core = await getDataSource('qCore');
      const other = await visibleQuestion(core.manager, 'core')
        .andWhere('q.question_code = :code', { code: question.questionCode }).getRawOne();
      if (sameQuestion(question, other)) throw unlinkFirst();
    }
    return archiveQuestion(manager, track, 'deleted', question);
  });
}

export async function unlinkCoreQuestion(code) {
  const academic = await getDataSource('qAcad');
  return academic.transaction(async (manager) => {
    const question = await academicQuestionByCode(manager, code);
    if (!question || Number(question.academicRecycled) || Number(question.coreRecycled)) return null;
    if (!supportsBothQuestionTracks(question.skill, question.taskSlug)) return null;
    if (sharedQuestionTable) {
      if (question.publishedTracks && question.publishedTracks !== 'both' && !Number(question.coreLinkDraft)) return null;
      return archiveQuestion(manager, 'core', 'unlinked', question);
    }
    if (question.coreInherited || Number(question.coreLinkDraft)) return archiveQuestion(manager, 'core', 'unlinked', question);

    const core = await getDataSource('qCore');
    return core.transaction(async (coreManager) => {
      const other = await visibleQuestion(coreManager, 'core').andWhere('q.question_code = :code', { code })
        .setLock('pessimistic_write').getRawOne();
      if (!sameQuestion(question, other)) return null;
      return archiveQuestion(coreManager, 'core', 'unlinked', other);
    });
  });
}

function splitCoreLinks(track, kind) {
  return !sharedQuestionTable && track === 'core' && kind === 'unlinked';
}

export async function listQuestionRecycleBin({ track, kind, skill, taskSlug, page, pageSize }) {
  const split = splitCoreLinks(track, kind);
  const sourceTracks = split ? ['academic', 'core'] : [track];
  const sources = await Promise.all(sourceTracks.map(async (sourceTrack) => {
    const source = await getDataSource(bankKey(sourceTrack));
    const query = source.createQueryBuilder().select([
      'bin.id AS id', 'bin.removed_at AS removedAt', 'q.id AS questionId',
      'q.title AS title', 'q.skill AS skill', 'q.task_slug AS taskSlug', 'q.is_active AS isActive', 'q.core_link_draft AS coreLinkDraft',
    ]).from(BIN, 'bin').innerJoin('questions', 'q', 'q.id = bin.question_id')
      .where('bin.track = :track AND bin.kind = :kind', { track, kind });
    restrictQuestionTasksToTrack(query, track, { sharedOnly: kind === 'unlinked' });
    if (skill) query.andWhere('q.skill = :skill', { skill });
    if (taskSlug) query.andWhere('q.task_slug = :taskSlug', { taskSlug });
    const count = Number((await query.clone().select('COUNT(*)', 'total').getRawOne()).total);
    return { sourceTrack, count, query: query.orderBy('bin.removed_at', 'DESC').addOrderBy('bin.id', 'DESC') };
  }));
  const total = sources.reduce((sum, { count }) => sum + count, 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const offset = (currentPage - 1) * pageSize;
  const populated = sources.filter(({ count }) => count);
  const merge = populated.length > 1;
  const batches = await Promise.all(populated.map(async ({ query, sourceTrack }) => {
    const rows = await query.offset(merge ? 0 : offset).limit(merge ? offset + pageSize : pageSize).getRawMany();
    return rows.map(({ coreLinkDraft, ...row }) => ({
      ...row,
      id: split && sourceTrack === 'core' ? `core-${row.id}` : row.id,
      questionId: Number(row.questionId) + (split && sourceTrack === 'academic' ? CORE_INHERITED_ID_OFFSET : 0),
      isActive: Boolean(row.isActive) && !(track === 'core' && Number(coreLinkDraft)),
    }));
  }));
  const rows = batches.flat();
  const items = merge ? rows.sort((a, b) => new Date(b.removedAt) - new Date(a.removedAt)
    || String(b.id).localeCompare(String(a.id), 'en', { numeric: true })).slice(offset, offset + pageSize) : rows;
  return { items, page: currentPage, pageSize, total, totalPages };
}

export async function updateRecycledQuestion({ track, kind, entryId, restore }) {
  const split = splitCoreLinks(track, kind);
  const coreCopy = String(entryId).startsWith('core-');
  if (coreCopy && !split) return null;
  const sourceTrack = split && !coreCopy ? 'academic' : track;
  const source = await getDataSource(bankKey(sourceTrack));
  const id = Number(coreCopy ? String(entryId).slice(5) : entryId);
  const entryQuery = (manager) => manager.createQueryBuilder().select('bin.question_id', 'questionId').from(BIN, 'bin')
    .where('bin.id = :id AND bin.track = :track AND bin.kind = :kind', { id, track, kind });
  const update = () => source.transaction(async (manager) => {
    const entry = entryQuery(manager);
    const reference = await entry.getRawOne();
    if (!reference) return null;
    const question = await questionForRecycle(manager).andWhere('q.id = :id', { id: reference.questionId })
      .setLock('pessimistic_write').getRawOne();
    if (!question || !await entry.setLock('pessimistic_write').getRawOne()) return null;

    const removeEntry = () => manager.createQueryBuilder().delete().from(BIN).where('id = :id', { id }).execute();
    const updateQuestion = (values) => manager.createQueryBuilder().update('questions').set(values)
      .where('id = :id', { id: question.id }).execute();

    if (restore) {
      const requiredTrack = getRequiredQuestionTrack(question.skill, question.taskSlug);
      if (requiredTrack && (track !== requiredTrack || kind === 'unlinked')) {
        throw removalConflict('This question cannot be restored to the selected PTE track.');
      }
      if (kind === 'unlinked' && !coreCopy) {
        const sourceInBin = await recycledEntryForTrack(manager, 'academic', question.id);
        if (sourceInBin) throw removalConflict('Restore the Academic source before restoring its Core link.');
        if (split && ((!question.coreInherited && !Number(question.coreLinkDraft)) || !supportsBothQuestionTracks(question.skill, question.taskSlug))) {
          throw removalConflict('The Academic source is no longer available for this Core link.');
        }
      }
      await removeEntry();
      return { changes: trackChange(track, question) };
    }

    if (track === 'academic' && Number(question.coreLinkDraft)) {
      throw removalConflict('Permanently unlink this question in the PTE Core Recycle Bin before deleting its Academic source.');
    }
    if (split && !coreCopy) {
      await updateQuestion({ core_inherited: 0, core_link_draft: 0 });
      await removeEntry();
    } else if (sharedQuestionTable && supportsBothQuestionTracks(question.skill, question.taskSlug)
        && (!question.publishedTracks || question.publishedTracks === 'both' || Number(question.coreLinkDraft))) {
      await updateQuestion({ published_tracks: track === 'core' ? 'academic' : 'core', core_link_draft: 0 });
      await removeEntry();
    } else {
      if (!sharedQuestionTable && track === 'academic' && question.coreInherited
          && supportsBothQuestionTracks(question.skill, question.taskSlug)) {
        throw removalConflict('Permanently unlink this question in the PTE Core Recycle Bin before deleting its Academic source.');
      }
      await manager.createQueryBuilder().delete().from('questions').where('id = :id', { id: question.id }).execute();
    }
    return { changes: [] };
  });

  if (restore && !sharedQuestionTable && sourceTrack === 'core') {
    const reference = await entryQuery(source.manager).innerJoin('questions', 'q', 'q.id = bin.question_id')
      .addSelect('q.question_code', 'questionCode').getRawOne();
    if (!reference) return null;
    const academic = await getDataSource('qAcad');
    return academic.transaction(async (manager) => {
      await academicQuestionByCode(manager, reference.questionCode);
      return update();
    });
  }
  return update();
}
