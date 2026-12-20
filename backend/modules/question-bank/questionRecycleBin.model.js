import { getDataSource } from '../../config/database.js';
import { CORE_INHERITED_ID_OFFSET, MAX_QUESTION_REFERENCE_ID } from '../../shared/questionReference.js';
import { bankKey, questionInRecycleBin, sharedQuestionTable, visibleInTrack } from './questionBankStorage.js';
import { supportsBothQuestionTracks } from './questionTracks.js';

const BIN = 'question_recycle_bin';

function removalConflict(message) {
  return Object.assign(new Error(message), { statusCode: 409 });
}

function questionForRecycle(manager) {
  return manager.createQueryBuilder().select([
    'q.id AS id', 'q.question_code AS questionCode', 'q.skill AS skill', 'q.task_slug AS taskSlug', 'q.is_active AS isActive',
    'q.core_inherited AS coreInherited', 'q.published_tracks AS publishedTracks',
  ]).from('questions', 'q');
}

function trackChange(track, { isActive, skill, taskSlug }) {
  return isActive ? [{ track, skill, taskSlug }] : [];
}

export async function recycleQuestionInTrack(track, idOrCode) {
  const ref = String(idOrCode);
  const numericId = /^\d+$/.test(ref) && Number(ref) > 0 && Number(ref) <= MAX_QUESTION_REFERENCE_ID ? Number(ref) : 0;
  const isInheritedId = !sharedQuestionTable && track === 'core' && numericId > CORE_INHERITED_ID_OFFSET;

  async function recycle(sourceTrack, inherited) {
    const source = await getDataSource(bankKey(sourceTrack));
    return source.transaction(async (manager) => {
      const query = visibleInTrack(questionForRecycle(manager), track);
      if (inherited) query.andWhere('q.core_inherited = 1').andWhere(`NOT ${questionInRecycleBin('academic')}`);
      const id = inherited ? (isInheritedId ? numericId - CORE_INHERITED_ID_OFFSET : 0) : numericId;
      const byCode = () => query.clone().andWhere('q.question_code = :ref', { ref }).setLock('pessimistic_write').getRawOne();
      const byId = id && await query.clone().andWhere('q.id = :id', { id }).setLock('pessimistic_write').getRawOne();
      const question = byId || (!isInheritedId && await byCode());
      if (!question) return null;
      const alreadyRecycled = await manager.createQueryBuilder().select('id').from(BIN, 'bin')
        .where('question_id = :id AND track = :track', { id: question.id, track }).setLock('pessimistic_write').getRawOne();
      if (alreadyRecycled) return null;
      if (!sharedQuestionTable && track === 'academic' && question.coreInherited) {
        const coreEntry = await manager.createQueryBuilder().select('id').from(BIN, 'bin')
          .where("question_id = :id AND track = 'core'", { id: question.id }).setLock('pessimistic_write').getRawOne();
        if (!coreEntry) throw removalConflict('Unlink the question from PTE Core before moving its Academic source to the Recycle Bin.');
      }
      const kind = inherited ? 'unlinked' : 'deleted';
      await manager.createQueryBuilder().insert().into(BIN)
        .values({ question_id: question.id, track, kind }).updateEntity(false).execute();
      return { kind, changes: trackChange(track, question) };
    });
  }

  if (isInheritedId) return recycle('academic', true);
  if (!sharedQuestionTable && track === 'core' && !numericId) {
    const inherited = await recycle('academic', true);
    if (inherited) return inherited;
  }
  return recycle(track, false);
}

function recycleSource(track, kind) {
  return getDataSource(bankKey(!sharedQuestionTable && kind === 'unlinked' ? 'academic' : track));
}

export async function listQuestionRecycleBin({ track, kind, skill, taskSlug, page, pageSize }) {
  const source = await recycleSource(track, kind);
  const query = source.createQueryBuilder().select([
    'bin.id AS id', 'bin.removed_at AS removedAt', 'q.id AS questionId',
    'q.title AS title', 'q.skill AS skill', 'q.task_slug AS taskSlug', 'q.is_active AS isActive',
  ]).from(BIN, 'bin').innerJoin('questions', 'q', 'q.id = bin.question_id')
    .where('bin.track = :track AND bin.kind = :kind', { track, kind });
  if (skill) query.andWhere('q.skill = :skill', { skill });
  if (taskSlug) query.andWhere('q.task_slug = :taskSlug', { taskSlug });
  const total = Number((await query.clone().select('COUNT(*)', 'total').getRawOne()).total);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const rows = await query.orderBy('bin.removed_at', 'DESC').addOrderBy('bin.id', 'DESC')
    .offset((currentPage - 1) * pageSize).limit(pageSize).getRawMany();
  const items = rows.map((row) => ({
    ...row,
    questionId: Number(row.questionId) + (kind === 'unlinked' && !sharedQuestionTable ? CORE_INHERITED_ID_OFFSET : 0),
    isActive: Boolean(row.isActive),
  }));
  return { items, page: currentPage, pageSize, total, totalPages };
}

export async function updateRecycledQuestion({ track, kind, entryId, restore }) {
  const source = await recycleSource(track, kind);
  return source.transaction(async (manager) => {
    const entry = manager.createQueryBuilder().select('bin.question_id', 'questionId').from(BIN, 'bin')
      .where('bin.id = :entryId AND bin.track = :track AND bin.kind = :kind', { entryId, track, kind });
    const reference = await entry.getRawOne();
    if (!reference) return null;
    const question = await questionForRecycle(manager).andWhere('q.id = :id', { id: reference.questionId })
      .setLock('pessimistic_write').getRawOne();
    if (!question || !await entry.setLock('pessimistic_write').getRawOne()) return null;

    const removeEntry = () => manager.createQueryBuilder().delete().from(BIN).where('id = :entryId', { entryId }).execute();
    const updateQuestion = (values) => manager.createQueryBuilder().update('questions').set(values)
      .where('id = :id', { id: question.id }).execute();

    if (restore) {
      if (kind === 'unlinked') {
        const sourceInBin = await manager.createQueryBuilder().select('id').from(BIN, 'bin')
          .where("question_id = :id AND track = 'academic'", { id: question.id }).setLock('pessimistic_write').getRawOne();
        if (sourceInBin) throw removalConflict('Restore the Academic source before restoring its Core link.');
        if (!question.coreInherited || !supportsBothQuestionTracks(question.skill, question.taskSlug)) {
          throw removalConflict('The Academic source is no longer available for this Core link.');
        }
      }
      await removeEntry();
      return { changes: trackChange(track, question) };
    }

    if (kind === 'unlinked') {
      await updateQuestion({ core_inherited: 0 });
      await removeEntry();
    } else if (sharedQuestionTable && (!question.publishedTracks || question.publishedTracks === 'both')) {
      await updateQuestion({ published_tracks: track === 'core' ? 'academic' : 'core' });
      await removeEntry();
    } else {
      if (!sharedQuestionTable && track === 'academic' && question.coreInherited) {
        throw removalConflict('Permanently unlink this question in the PTE Core Recycle Bin before deleting its Academic source.');
      }
      await manager.createQueryBuilder().delete().from('questions').where('id = :id', { id: question.id }).execute();
    }
    return { changes: [] };
  });
}
