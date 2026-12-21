import { once } from 'node:events';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import yazl from 'yazl';
import { asyncHandler, sendError } from '../../../shared/apiResponse.js';
import { parseJsonColumn } from '../../../shared/jsonUtils.js';
import { PRACTICE_SKILL_GROUPS, QUESTION_TRACK_LABELS } from '../../../shared/practiceTasksMeta.js';
import { QUESTION_EXPORT_MODES, questionArchiveName } from '../../../shared/questionExport.js';
import { listQuestionArchiveMedia } from '../../media/media.model.js';
import { ensureQuestionBankTables } from '../questionBank.model.js';
import { getRequiredQuestionTrack } from '../questionTracks.js';
import { iterateQuestionExportBatches } from './questionArchiveData.js';
import { describeArchiveQuestion, indexArchiveCounterparts, linkedArchiveQuestion } from './questionArchiveLinks.js';
import { exportQuestionMedia, questionMediaReferences } from './questionArchiveMedia.js';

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

  const useReferences = scope.linked === QUESTION_EXPORT_MODES.references;
  const manifest = {
    version: 2,
    exportedAt: new Date().toISOString(),
    ...scope,
    trackName: QUESTION_TRACK_LABELS[scope.track],
    scope: 'Published and draft questions in the module, outside the selected track’s Recycle Bin.',
    linkedQuestionNotes: useReferences
      ? 'Reference entries point to the matching question.json in the other track’s full ZIP.'
      : 'Every question has a question.json. Linked question details point to the matching entry in the other track’s full ZIP.',
    mediaNotes: 'Full question entries include available stored media. External URLs and inline data are preserved in the question record. Missing or unavailable media is listed in the question’s media details.',
    questionCount: 0,
    fullQuestionCount: 0,
    referenceCount: 0,
    questions: [],
    mediaReferencesByStatus: {},
  };

  try {
    for await (const { questions, counterparts } of iterateQuestionExportBatches(scope, signal)) {
      const byCode = indexArchiveCounterparts(counterparts);
      const entries = questions.map((question) => {
        const { record } = question;
        const details = describeArchiveQuestion(question);
        const linkedQuestion = linkedArchiveQuestion(question, byCode);
        if (useReferences && linkedQuestion) return { details, linkedQuestion };

        const promptDocument = parseJsonColumn(record.prompt_document_json);
        const modelAnswer = parseJsonColumn(record.model_answer_json);
        const references = questionMediaReferences(record, promptDocument, modelAnswer, hostname);
        return { details, linkedQuestion, question, promptDocument, modelAnswer, references };
      });
      const references = entries.flatMap(({ references }) => references ?? []);
      const ids = [...new Set(references.flatMap(({ assetId }) => assetId ? [assetId] : []))];
      const keys = [...new Set(references.flatMap(({ assetKey }) => assetKey ? [assetKey.toLowerCase()] : []))];
      const assets = await listQuestionArchiveMedia(ids, keys);
      const assetsByReference = {
        byId: new Map(assets.map((asset) => [Number(asset.id), asset])),
        byKey: new Map(assets.map((asset) => [asset.asset_key.toLowerCase(), asset])),
      };
      for (const { details, linkedQuestion, question, promptDocument, modelAnswer, references: mediaReferences } of entries) {
        signal.throwIfAborted();
        const folder = `questions/${details.reference}`;
        const link = linkedQuestion ? { linkedQuestion } : {};
        if (!question) {
          const path = `${folder}/reference.json`;
          const entry = { ...details, kind: 'reference', ...link };
          await addJson(path, entry);
          manifest.questions.push({ ...entry, path });
          manifest.referenceCount += 1;
          continue;
        }

        const path = `${folder}/question.json`;
        const entry = { ...details, kind: 'full', ...link };
        const media = await exportQuestionMedia(mediaReferences, assetsByReference, folder, addEntry, signal);
        await addJson(path, {
          ...entry, storedRecord: question.record, promptDocument, modelAnswer,
          tags: question.tags, recycleBinEntries: question.recycleEntries, media,
        });
        manifest.questions.push({ ...entry, path });
        manifest.fullQuestionCount += 1;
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
  const linked = req.query.linked ?? QUESTION_EXPORT_MODES.full;
  const task = PRACTICE_SKILL_GROUPS.find((group) => group.skill === skill)?.tasks.find(({ slug }) => slug === taskSlug);
  if (!Object.hasOwn(QUESTION_TRACK_LABELS, track) || !task) return sendError(res, 'Choose a valid question track and module.', 400);
  if (typeof linked !== 'string' || !Object.hasOwn(QUESTION_EXPORT_MODES, linked)) {
    return sendError(res, 'Choose a valid ZIP export format.', 400);
  }
  const requiredTrack = getRequiredQuestionTrack(skill, taskSlug);
  if (requiredTrack && requiredTrack !== track) return sendError(res, `This module is available in ${QUESTION_TRACK_LABELS[requiredTrack]}.`, 400);

  await ensureQuestionBankTables();
  const scope = { track, skill, taskSlug, linked, module: task.title };
  res.attachment(questionArchiveName(scope));
  if (req.method === 'HEAD') return res.end();
  return writeQuestionArchive(res, scope, req.hostname?.toLowerCase() || 'ninetypte.com');
});
