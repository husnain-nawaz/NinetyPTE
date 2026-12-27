import {
  MAX_VOICE_PITCH_HZ,
  MIN_VOICE_PITCH_HZ,
  VOICE_PITCH_SESSION_MS,
  summarizeVoicePitch,
} from '../../shared/voicePitch.js';
import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';

const TABLE = 'voice_pitch_results';
const SESSION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_SAMPLES = 400;
let tableReady;

export function ensureVoicePitchResultsTable() {
  tableReady ??= ensureTables('practice', [TABLE]).catch(error => {
    tableReady = null;
    throw error;
  });
  return tableReady;
}

function invalidResult(message) {
  return Object.assign(new Error(message), { statusCode: 400, userMessage: message });
}

function normalizeSession(payload) {
  const { sessionId, durationMs, samples } = payload || {};
  if (typeof sessionId !== 'string' || !SESSION_ID_PATTERN.test(sessionId) ||
      !Number.isInteger(durationMs) || durationMs < 1 || durationMs > VOICE_PITCH_SESSION_MS ||
      !Array.isArray(samples) || !samples.length || samples.length > MAX_SAMPLES) {
    throw invalidResult('Invalid voice pitch session.');
  }

  let previousTime = -1;
  const points = samples.map(sample => {
    const { timeMs, hz, dbfs, clarity, clipped } = sample || {};
    if (!Number.isInteger(timeMs) || timeMs <= previousTime || timeMs > durationMs ||
        !Number.isInteger(hz) || (hz !== 0 && (hz < MIN_VOICE_PITCH_HZ || hz > MAX_VOICE_PITCH_HZ)) ||
        !Number.isInteger(dbfs) || dbfs < -120 || dbfs > 0 ||
        !Number.isInteger(clarity) || clarity < 0 || clarity > 100 || (hz > 0 && clarity < 85) ||
        typeof clipped !== 'boolean') {
      throw invalidResult('Invalid voice pitch measurements.');
    }
    previousTime = timeMs;
    return { timeMs, hz, dbfs, clarity, clipped };
  });
  const summary = summarizeVoicePitch(points);
  if (summary.score === null) throw invalidResult('Record a little more speech before saving a pitch result.');
  return { sessionId: sessionId.toLowerCase(), durationMs, points, summary };
}

function presentResult(row) {
  if (!row) return null;
  return {
    sessionId: row.session_id,
    savedAt: row.created_at,
    durationMs: row.duration_ms,
    samples: JSON.parse(row.samples_json),
    summary: {
      score: row.score,
      averageHz: row.average_hz,
      minHz: row.min_hz,
      maxHz: row.max_hz,
      averageDbfs: row.average_dbfs,
      voicedSamples: row.voiced_samples,
      clippedSamples: row.clipped_samples,
    },
  };
}

export async function saveVoicePitchResult(userId, payload) {
  const { sessionId, durationMs, points, summary } = normalizeSession(payload);
  await ensureVoicePitchResultsTable();
  const source = await getDataSource('practice');
  const results = source.getRepository(TABLE);
  try {
    await results.insert({
      user_id: userId,
      session_id: sessionId,
      duration_ms: durationMs,
      score: summary.score,
      average_hz: summary.averageHz,
      min_hz: summary.minHz,
      max_hz: summary.maxHz,
      average_dbfs: summary.averageDbfs,
      voiced_samples: summary.voicedSamples,
      clipped_samples: summary.clippedSamples,
      samples_json: JSON.stringify(points),
    });
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
  }
  return presentResult(await results.findOneByOrFail({ user_id: userId, session_id: sessionId }));
}

export async function getLatestVoicePitchResult(userId) {
  await ensureVoicePitchResultsTable();
  const source = await getDataSource('practice');
  const result = await source.getRepository(TABLE).createQueryBuilder('pitch')
    .where('pitch.user_id = :userId', { userId }).andWhere(visibleLearningData(TABLE, 'pitch')).orderBy('pitch.id', 'DESC').getOne();
  return presentResult(result);
}
