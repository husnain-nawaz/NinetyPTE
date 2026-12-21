import { once } from 'node:events';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import yazl from 'yazl';
import { asyncHandler, sendError } from '../../shared/apiResponse.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { PRACTICE_SKILL_GROUPS, QUESTION_TRACK_LABELS } from '../../shared/practiceTasksMeta.js';
import { CORE_INHERITED_ID_OFFSET, getQuestionReference } from '../../shared/questionReference.js';
import { listQuestionArchiveMedia } from '../media/media.model.js';
import { exportQuestionMedia, questionMediaReferences } from './questionArchiveMedia.js';
import { ensureQuestionBankTables, iterateQuestionExportBatches } from './questionBank.model.js';
import { getRequiredQuestionTrack } from './questionTracks.js';

function groupByQuestion(records) {
  const byQuestion = new Map();
  for (const item of records) {
    const id = Number(item.question_id);
    if (!byQuestion.has(id)) byQuestion.set(id, []);
    byQuestion.get(id).push(item);
  }
  return byQuestion;
}

async function writeQuestionArchive(res, scope, hostname) {
  const controller = new AbortController();
  const { signal } = controller;
  const archive = new yazl.ZipFile();
  archive.on('error', (error) => archive.outputStream.destroy(error));
  const transmission = pipeline(archive.outputStream, res).catch((error) => {
    controller.abort(error);
    return error;
  });

  async function addEntry(path, stream, options) {
    signal.throwIfAborted();
    const consumed = once(stream, 'end', { signal });
    archive.addReadStream(stream, path, options);
    await consumed;
  }

  function addJson(path, value) {
    const json = Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
    return addEntry(path, Readable.from([json], { objectMode: false, signal }), { size: json.length });
  }

  const manifest = {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...scope,
    trackName: QUESTION_TRACK_LABELS[scope.track],
    scope: 'Published and draft questions in the module, outside the selected track’s Recycle Bin.',
    mediaNotes: 'Available stored media is included. Linked URLs and inline data are preserved in the question record. Missing or unavailable media is listed in the question’s media details.',
    questions: [],
    mediaReferencesByStatus: {},
  };

  try {
    for await (const batch of iterateQuestionExportBatches(scope, signal)) {
      const questions = batch.records.map((record) => {
        const promptDocument = parseJsonColumn(record.prompt_document_json);
        const modelAnswer = parseJsonColumn(record.model_answer_json);
        return { record, promptDocument, modelAnswer, references: questionMediaReferences(record, promptDocument, modelAnswer, hostname) };
      });
      const references = questions.flatMap(({ references }) => references);
      const ids = [...new Set(references.flatMap(({ assetId }) => assetId ? [assetId] : []))];
      const keys = [...new Set(references.flatMap(({ assetKey }) => assetKey ? [assetKey.toLowerCase()] : []))];
      const assets = await listQuestionArchiveMedia(ids, keys);
      const assetsByReference = {
        byId: new Map(assets.map((asset) => [Number(asset.id), asset])),
        byKey: new Map(assets.map((asset) => [asset.asset_key.toLowerCase(), asset])),
      };
      const tags = groupByQuestion(batch.tags);
      const recycleEntries = groupByQuestion(batch.recycleEntries);

      for (const { record, promptDocument, modelAnswer, references: mediaReferences } of questions) {
        signal.throwIfAborted();
        const storedId = Number(record.id);
        const id = storedId + (batch.inherited ? CORE_INHERITED_ID_OFFSET : 0);
        const reference = getQuestionReference({ id, skill: scope.skill, taskSlug: scope.taskSlug });
        const folder = `questions/${reference}`;
        const path = `${folder}/question.json`;
        const status = Number(record.is_active) && !(scope.track === 'core' && Number(record.core_link_draft)) ? 'published' : 'draft';
        const media = await exportQuestionMedia(mediaReferences, assetsByReference, folder, addEntry, signal);
        await addJson(path, {
          reference, id, track: scope.track, status,
          sourceBank: batch.sharedQuestionTable ? 'shared' : batch.sourceTrack,
          storedRecord: record, promptDocument, modelAnswer,
          tags: tags.get(storedId) || [], recycleBinEntries: recycleEntries.get(storedId) || [],
          media,
        });
        manifest.questions.push({ id, questionCode: record.question_code, reference, status, path });
        for (const item of media) {
          manifest.mediaReferencesByStatus[item.status] = (manifest.mediaReferencesByStatus[item.status] || 0) + 1;
        }
      }
    }
    manifest.questionCount = manifest.questions.length;
    await addJson('manifest.json', manifest);
    archive.end();
    const error = await transmission;
    if (error) throw error;
  } catch (error) {
    archive.outputStream.destroy(error);
    await transmission;
    if (!res.destroyed && !res.headersSent) throw error;
    if (error.code !== 'ERR_STREAM_PREMATURE_CLOSE' && error.name !== 'AbortError') {
      console.error('[Question ZIP]', error.message);
    }
  } finally {
    controller.abort();
  }
}

export const downloadQuestionModuleArchive = asyncHandler(async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const { track } = req.params;
  const { skill, taskType: taskSlug } = req.query;
  const task = PRACTICE_SKILL_GROUPS.find((group) => group.skill === skill)?.tasks.find(({ slug }) => slug === taskSlug);
  if (!Object.hasOwn(QUESTION_TRACK_LABELS, track) || !task) return sendError(res, 'Choose a valid question track and module.', 400);
  const requiredTrack = getRequiredQuestionTrack(skill, taskSlug);
  if (requiredTrack && requiredTrack !== track) return sendError(res, `This module is available in ${QUESTION_TRACK_LABELS[requiredTrack]}.`, 400);

  await ensureQuestionBankTables();
  res.attachment(`${track}-${skill}-${taskSlug}-questions.zip`);
  if (req.method === 'HEAD') return res.end();
  return writeQuestionArchive(res, { track, skill, taskSlug, module: task.title }, req.hostname?.toLowerCase() || 'ninetypte.com');
});
