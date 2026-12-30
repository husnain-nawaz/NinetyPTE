import { readFile } from 'node:fs/promises';
import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { advanceMockTiming, expireMockTiming, mockTimingDeadlines } from '../../shared/mockTestTiming.js';
import { hasPublishedMockAnswer, MOCK_ANSWER_REQUIRED, MOCK_SPEAKING_TIMING } from '../../shared/mockAnswerRules.js';
import { mockRecordingKey } from '../../shared/mockPreparationStorage.js';
import { scoreAndPersistAttempt } from '../ai-evaluation/aiScoring.service.js';
import { assertOpenedMockAccess, withMockStartAccess } from './mockAccess.js';
import { getPublishedMock, withPublishedMockVersion } from './mockTestDrafts.model.js';
import { withMockMedia } from './mockExamMedia.js';
import { buildManagedMockReport, publicMockQuestion } from './mockExamContent.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { listSavedMockScores, readSavedMockScore } from './scores/mockScoreHistory.model.js';
import { resolveStoredMediaFile, saveUserVoiceAttemptFile } from '../media/voiceStorage.service.js';

let ready;
const sessionRepository = (manager) => manager.getRepository('mock_sessions');
const responseRepository = (manager) => manager.getRepository('mock_responses');
const reportRepository = (manager) => manager.getRepository('mock_score_reports');
const examError = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const runPosition = (row) => parseJsonColumn(row.answers_json, { ordinal: 0 });
const examTiming = (exam) => exam.mode === 'sectional' ? null : exam.timing;

export async function examSource() {
  ready ??= ensureTables('mocks', ['mock_sessions', 'mock_responses', 'mock_score_reports']).catch((error) => {
    ready = undefined;
    throw error;
  });
  await ready;
  return getDataSource('mocks');
}

function recordingOwner(user) {
  return { id: user.id, name: user.name, email: user.email, accountNumber: user.accountNumber };
}

async function saveRecording(user, exam, attemptId, ordinal, question, response) {
  const { audioBase64, audioMimeType, ...rest } = response;
  const owner = String(exam.recordingOwner?.id) === String(user.id)
    ? { ...exam.recordingOwner, accountNumber: user.accountNumber ?? exam.recordingOwner.accountNumber }
    : recordingOwner(user);
  const file = await saveUserVoiceAttemptFile(user.id, {
    audioBase64, mimeType: audioMimeType || 'audio/webm', durationSeconds: rest.durationSeconds,
    transcriptText: (question.transcriptText || question.promptText || '').slice(0, 500),
    track: exam.track, skill: question.skill, taskSlug: question.taskSlug,
    mock: { owner, exam, attemptId, ordinal, question },
  });
  return { ...rest, recordingUrl: file.fileUrl };
}

async function findRun(manager, userId, id, lock = false) {
  const query = sessionRepository(manager).createQueryBuilder('s')
    .where('s.id = :id AND s.user_id = :userId AND s.exam_json IS NOT NULL', { id, userId })
    .andWhere(visibleLearningData('mock_sessions', 's'));
  if (lock) query.setLock('pessimistic_write');
  const row = await query.getOne();
  if (!row) throw examError('Mock attempt not found.', 404);
  return row;
}

async function closeRun(manager, row, now) {
  const completedAt = row.expires_at && row.expires_at < now ? row.expires_at : now;
  const elapsed = Math.max(0, Math.floor((completedAt - row.started_at) / 1000));
  const update = { status: 'completed', completed_at: completedAt, elapsed_seconds: elapsed };
  await sessionRepository(manager).update(row.id, update);
  return { ...row, ...update };
}

function publicRun(row) {
  const exam = parseJsonColumn(row.exam_json);
  const position = runPosition(row);
  const ordinal = position.ordinal;
  const timing = examTiming(exam);
  const limits = timing && row.status === 'in_progress' ? mockTimingDeadlines(timing, position) : null;
  const overallDeadline = row.expires_at?.getTime() ?? null;
  const question = row.status === 'in_progress' ? exam.questions[ordinal] : null;
  let skillQuestionNumber = 0;
  let skillQuestionCount = 0;
  if (question) {
    for (const [index, item] of exam.questions.entries()) {
      if (item.skill !== question.skill) continue;
      skillQuestionCount += 1;
      if (index <= ordinal) skillQuestionNumber += 1;
    }
  }
  return {
    id: row.id, ordinal, status: row.status, title: exam.title, durationMinutes: exam.durationMinutes,
    questionCount: exam.questions.length, mode: exam.mode, skillSection: exam.skillSection,
    deadline: limits ? Math.min(limits.deadline, overallDeadline) : overallDeadline,
    partLabel: limits?.part.label ?? null,
    partDeadline: limits ? Math.min(limits.partDeadline, overallDeadline) : null,
    questionDeadline: limits?.questionDeadline ?? null,
    serverNow: Date.now(),
    skillQuestionNumber, skillQuestionCount,
    question: question ? publicMockQuestion(question, ordinal) : null,
  };
}

async function syncRunTiming(manager, row, exam, now) {
  const timing = examTiming(exam);
  if (timing) {
    const position = runPosition(row);
    const expired = expireMockTiming(timing, position, now.getTime());
    if (expired.completedAt !== undefined) return closeRun(manager, row, new Date(expired.completedAt));
    if (row.expires_at <= now) return closeRun(manager, row, now);
    if (expired.state !== position) {
      const answersJson = serializeJsonParam(expired.state);
      await sessionRepository(manager).update(row.id, { answers_json: answersJson });
      return { ...row, answers_json: answersJson };
    }
  } else if (row.expires_at && row.expires_at <= now) return closeRun(manager, row, now);
  return row;
}

export function startManagedMock(user, code, version, key, learningStartedAt) {
  return withMockStartAccess(user, code, learningStartedAt, () => openManagedMock(user, code, version, key));
}

async function openManagedMock(user, code, version, key) {
  const userId = user.id;
  const source = await examSource();
  const repository = sessionRepository(source);
  const previous = await repository.findOneBy({ exam_key: key, user_id: userId, blueprint_code: code });
  if (previous) return loadManagedMock(user, previous.id, false);
  const exam = await getPublishedMock(code);
  if (!exam || exam.version !== version) throw examError('This mock changed. Refresh the catalog before starting.', 409);
  const startedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
  const timed = exam.mode !== 'sectional';
  try {
    const inserted = await withMockMedia(exam.questions, () => withPublishedMockVersion(code, version, () => repository.insert({
      exam_key: key, exam_json: serializeJsonParam({ ...exam, recordingOwner: recordingOwner(user) }),
      blueprint_code: code, user_id: userId, title: exam.title, track: exam.track,
      mode: exam.mode, skill_section: exam.skillSection, status: 'in_progress',
      answers_json: serializeJsonParam({ ordinal: 0, questionStartedAt: startedAt.getTime(), partStartedAt: startedAt.getTime() }), started_at: startedAt,
      expires_at: timed ? new Date(startedAt.getTime() + exam.durationMinutes * 60_000) : null,
    })));
    return loadManagedMock(user, inserted.raw.insertId, false);
  } catch (error) {
    if ((error.driverError?.code ?? error.code) !== 'ER_DUP_ENTRY') throw error;
    const existing = await repository.findOneBy({ exam_key: key, user_id: userId, blueprint_code: code });
    if (!existing) throw examError('Start the mock again from its catalog entry.', 409);
    return loadManagedMock(user, existing.id, false);
  }
}

export function readManagedMock(user, id) {
  return loadManagedMock(user, id, true);
}

async function loadManagedMock(user, id, checkAccess) {
  const source = await examSource();
  return source.transaction(async (manager) => {
    let row = await findRun(manager, user.id, id, true);
    if (checkAccess && row.status === 'in_progress') await assertOpenedMockAccess(user, row.blueprint_code);
    const now = new Date();
    if (row.status === 'in_progress') row = await syncRunTiming(manager, row, parseJsonColumn(row.exam_json), now);
    return publicRunWithResponse(manager, row);
  });
}

async function publicRunWithResponse(manager, row) {
  const result = publicRun(row);
  if (!result.question) return result;
  const answer = await responseRepository(manager).findOneBy({ session_id: row.id, ordinal: result.ordinal });
  return { ...result, response: parseJsonColumn(answer?.response_json, {}) };
}

export async function checkpointManagedMock(user, id, { ordinal, response, advance, finish }, staff) {
  const source = await examSource();
  return source.transaction(async (manager) => {
    let row = await findRun(manager, user.id, id, true);
    if (row.status !== 'in_progress') return publicRun(row);
    await assertOpenedMockAccess(user, row.blueprint_code, staff);
    const now = new Date();
    const exam = parseJsonColumn(row.exam_json);
    row = await syncRunTiming(manager, row, exam, now);
    if (row.status !== 'in_progress') return publicRun(row);
    const position = runPosition(row);
    const current = position.ordinal;
    if (ordinal !== current) return publicRunWithResponse(manager, row);
    const last = current === exam.questions.length - 1;
    if (finish && !last) throw examError('Finish is available on the last question.', 409);
    if (!response && !advance && !finish) return publicRun(row);

    const answers = responseRepository(manager);
    const key = { session_id: id, ordinal };
    const question = exam.questions[ordinal];
    const display = publicMockQuestion(question, ordinal);
    const questionStartedAt = position.questionStartedAt ?? row.started_at.getTime();
    let stored = response;
    let changed = Boolean(response);
    if (!response || question.skill === 'speaking') {
      const existing = await answers.findOneBy(key);
      stored = parseJsonColumn(existing?.response_json, {});
      changed = false;
    }
    if (response) {
      if (question.skill === 'speaking') {
        if (response.audioBase64?.trim() && (staff || !stored.recordingUrl)) {
          const [prepSeconds] = MOCK_SPEAKING_TIMING[question.taskSlug] ?? [10, 40];
          if (!staff && now.getTime() < questionStartedAt + prepSeconds * 1000) {
            throw examError('Wait for the preparation countdown before submitting a recording.', 409);
          }
          if (String(exam.recordingOwner?.id) !== String(user.id)) {
            exam.recordingOwner = recordingOwner(user);
            await sessionRepository(manager).update(id, { exam_json: serializeJsonParam(exam) });
          }
          stored = await saveRecording(user, exam, id, ordinal, question, response);
          changed = true;
        }
      } else {
        const { audioBase64: _audio, audioMimeType: _mime, ...answer } = response;
        stored = answer;
      }
    }
    const answered = hasPublishedMockAnswer(display, stored);
    if (!staff && (advance || finish) && !answered) throw examError(MOCK_ANSWER_REQUIRED, 409);
    if (changed && answered) {
      const timeSpentSeconds = Math.max(0, Math.floor((now.getTime() - questionStartedAt) / 1000));
      await answers.createQueryBuilder().insert().values({
        ...key, response_json: serializeJsonParam({ ...stored, timeSpentSeconds }),
      }).orUpdate(['response_json']).updateEntity(false).execute();
    } else if (changed) {
      await answers.delete(key);
    }
    if ((finish || advance) && last) return publicRun(await closeRun(manager, row, now));
    if (!advance) return publicRun(row);
    const timing = examTiming(exam);
    const next = timing ? advanceMockTiming(timing, position, current + 1, now.getTime()) : { ordinal: current + 1, questionStartedAt: now.getTime() };
    const answersJson = serializeJsonParam(next);
    await sessionRepository(manager).update(id, { answers_json: answersJson });
    return publicRun({ ...row, answers_json: answersJson });
  });
}

export async function gradeManagedQuestion(user, id, ordinal) {
  const startedAt = new Date();
  const source = await examSource();
  const reserved = await source.transaction(async (manager) => {
    const row = await findRun(manager, user.id, id, true);
    if (row.status !== 'completed') throw examError('Submit the mock before scoring.', 409);
    const exam = parseJsonColumn(row.exam_json);
    const question = exam.questions[ordinal];
    if (!question) throw examError('Question not found in this mock.', 404);
    const repository = responseRepository(manager);
    const key = { session_id: id, ordinal };
    const answer = await repository.findOneBy(key);
    if (!answer || answer.result_json) return null;
    if (answer.grading_at && Date.now() - answer.grading_at.getTime() < 180_000) return { busy: true };
    // Match the database's seconds precision when releasing the reservation.
    const reservation = new Date(Math.floor(Date.now() / 1000) * 1000);
    await repository.update(key, { grading_at: reservation });
    return { exam, question, key, reservation, response: parseJsonColumn(answer.response_json, {}) };
  });
  if (!reserved || reserved.busy) return { busy: Boolean(reserved?.busy) };
  const { exam, question, key, reservation } = reserved;
  const repository = responseRepository(source);
  try {
    let response = reserved.response;
    if (question.skill === 'speaking' && response.audioBase64) {
      response = await saveRecording(user, exam, id, ordinal, question, response);
      await repository.update({ ...key, grading_at: reservation }, { response_json: serializeJsonParam(response) });
    }
    const recordingUrl = response.recordingUrl;
    if (recordingUrl) {
      const assetKey = mockRecordingKey(recordingUrl);
      const recording = assetKey && await resolveStoredMediaFile(assetKey);
      if (!recording || recording.meta.purpose !== 'user_recording' || String(recording.meta.ownerUserId) !== String(user.id)) {
        throw examError('The saved recording is unavailable.', 409);
      }
      const audio = recording.legacyBuffer ?? await readFile(recording.fullPath);
      response = { ...response, audioBase64: audio.toString('base64'), audioMimeType: recording.meta.mimeType };
    }
    const evaluated = await scoreAndPersistAttempt(user, {
      sourceType: 'mock', track: exam.track, skill: question.skill, taskSlug: question.taskSlug, response,
    }, { mockQuestion: question, startedAt, savedMockRecordingUrl: recordingUrl });
    await repository.update({ ...key, grading_at: reservation }, {
      result_json: serializeJsonParam({
        overallScore: Number(evaluated.overallScore) || 0,
        readingScore: evaluated.breakdown?.writtenSummary?.readingScore,
        feedbackSummary: evaluated.feedbackSummary,
      }),
      grading_at: null,
    });
    return { busy: false };
  } catch (error) {
    await repository.update({ ...key, grading_at: reservation }, { grading_at: null });
    throw error;
  }
}

export async function readManagedReport(userId, id) {
  const source = await examSource();
  return source.transaction(async (manager) => {
    const row = await findRun(manager, userId, id, true);
    if (row.status !== 'completed') throw examError('Submit the mock before opening its score report.', 409);
    const responses = await responseRepository(manager).createQueryBuilder('r')
      .select(['r.ordinal AS ordinal', 'r.result_json AS resultJson',
        "JSON_UNQUOTE(JSON_EXTRACT(r.response_json, '$.timeSpentSeconds')) AS timeSpentSeconds",
        "JSON_UNQUOTE(JSON_EXTRACT(r.response_json, '$.durationSeconds')) AS recordingDurationSeconds",
        "JSON_UNQUOTE(JSON_EXTRACT(r.response_json, '$.recordingUrl')) AS recordingUrl"])
      .where('r.session_id = :id', { id }).getRawMany();
    const report = buildManagedMockReport(row, parseJsonColumn(row.exam_json),
      responses.map(({ ordinal, resultJson, timeSpentSeconds, recordingUrl, recordingDurationSeconds }) => ({
        ordinal: Number(ordinal), result: parseJsonColumn(resultJson), timeSpentSeconds: Number(timeSpentSeconds) || 0,
        recordingUrl, recordingDurationSeconds: Number(recordingDurationSeconds) || undefined,
      })));
    const reports = reportRepository(manager);
    const key = { session_id: id, user_id: userId };
    const previous = await reports.findOneBy(key);
    const values = {
      overall_score: report.overall ?? 0, speaking_score: report.speaking, writing_score: report.writing,
      reading_score: report.reading, listening_score: report.listening, ai_feedback_json: serializeJsonParam(report),
    };
    if (previous) await reports.update(previous.id, values);
    else await reports.insert({ ...key, ...values });
    return report;
  });
}

export async function listManagedReports(userId, track) {
  return listSavedMockScores(await examSource(), userId, track);
}

export async function readLegacyMockReport(userId, id) {
  return readSavedMockScore(await examSource(), userId, id);
}
