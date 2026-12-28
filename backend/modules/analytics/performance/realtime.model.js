import { getDataSource } from '../../../config/database.js';
import { ensureTables, readWithSchemaRecovery } from '../../../database/schema.js';
import { performanceTaskCode } from '../../../shared/performanceTasks.js';
import { visibleLearningData } from '../../learning-data/learningDataPolicy.js';
import { listPublishedMockProgress } from '../../mock-tests/mockTestDrafts.model.js';
import { listActiveQuestionMetadata } from '../../question-bank/questionBank.model.js';
import { summarizeMockCatalog, summarizePractice } from './attemptAnalytics.js';

let schemaReady;
const sharedReads = new Map();

async function cachedRead(key, read) {
  const current = sharedReads.get(key);
  if (current && Date.now() < current.expiresAt) return current.value;
  const entry = { expiresAt: Infinity };
  entry.value = read().then((value) => {
    entry.expiresAt = Date.now() + 20_000;
    return value;
  }).catch((error) => {
    sharedReads.delete(key);
    throw error;
  });
  sharedReads.set(key, entry);
  return entry.value;
}

function ensureAnalyticsSources() {
  schemaReady ??= Promise.all([
    ensureTables('aiEval', ['ai_evaluations']),
    ensureTables('practice', ['practice_attempts']),
    ensureTables('mocks', ['mock_sessions']),
  ]).catch((error) => {
    schemaReady = undefined;
    throw error;
  });
  return schemaReady;
}

async function practiceSources() {
  const [scoring, practice] = await Promise.all([getDataSource('aiEval'), getDataSource('practice')]);
  return [
    { query: scoring.getRepository('ai_evaluations').createQueryBuilder('a')
      .where("a.source_type = 'practice' AND a.source_ref_id NOT IN ('', 'adhoc')")
      .andWhere(visibleLearningData('ai_evaluations', 'a')),
    score: 'a.overall_score', ref: 'a.source_ref_id',
    duration: "CASE WHEN JSON_VALID(a.breakdown_json) THEN JSON_UNQUOTE(JSON_EXTRACT(a.breakdown_json, '$.durationSeconds')) END" },
    { query: practice.getRepository('practice_attempts').createQueryBuilder('a')
      .where("a.question_code <> ''").andWhere(visibleLearningData('practice_attempts', 'a')),
    score: 'CASE WHEN a.is_ai_scored = 1 AND a.score_max > 0 THEN a.score_obtained * 90 / a.score_max END',
    ref: 'a.question_code', duration: 'a.duration_seconds' },
  ];
}

async function readPractice(userId, track) {
  const sources = await practiceSources();
  const rows = await Promise.all(sources.map(({ query, score, ref, duration }) => query
    .select(['a.skill AS skill', 'a.task_slug AS taskSlug', 'a.created_at AS createdAt',
      `${score} AS score`, `${ref} AS questionCode`, `${duration} AS seconds`])
    .andWhere('a.user_id = :userId AND a.track = :track', { userId, track }).getRawMany()));
  return rows.flat();
}

export async function getRealtimePortalAnalytics(userId, { track, timeframe, questionFilter, homeTimeframe, tzOffsetMin, includeDailyPractice } = {}) {
  const safeTrack = track === 'core' ? 'core' : 'academic';
  const zoneMinutes = Number(tzOffsetMin) || 0;
  const offsetMs = Math.abs(zoneMinutes) <= 14 * 60 ? -zoneMinutes * 60_000 : 0;
  const [questions, attempts, mockTests] = await Promise.all([
    cachedRead(`questions:${safeTrack}`, () => listActiveQuestionMetadata(safeTrack)),
    readWithSchemaRecovery(() => readPractice(userId, safeTrack), ensureAnalyticsSources),
    readMockProgress(userId, safeTrack),
  ]);
  const options = { track: safeTrack, questions, attempts, timeframe, questionFilter, homeTimeframe, includeDailyPractice,
    nowMs: Date.now(), offsetMs };
  const summary = summarizePractice(options);
  const studyAnalytics = includeDailyPractice && (timeframe !== 'Last 30 days' || questionFilter !== 'All Questions')
    ? summarizePractice({ ...options, timeframe: 'Last 30 days', questionFilter: 'All Questions', includeDailyPractice: false }).analytics
    : summary.analytics;
  return { ...summary, mockTests, studyAnalytics };
}

async function readMockProgress(userId, track) {
  try {
    const [catalog, completed] = await Promise.all([
      cachedRead(`mocks:${track}`, () => listPublishedMockProgress(track)),
      readWithSchemaRecovery(async () => (await getDataSource('mocks')).getRepository('mock_sessions').createQueryBuilder('s')
        .select('s.blueprint_code', 'blueprintCode').distinct()
        .where("s.user_id = :userId AND s.track = :track AND s.status = 'completed'", { userId, track })
        .andWhere(visibleLearningData('mock_sessions', 's')).getRawMany(), ensureAnalyticsSources),
    ]);
    return summarizeMockCatalog(catalog, completed);
  } catch (error) {
    console.warn('[NinetyPTE analytics] Mock progress unavailable.', error.code ?? error.name);
    return null;
  }
}

async function readSitePracticeActivity(track) {
  const sources = await practiceSources();
  const rows = await Promise.all(sources.map(({ query }) => query
    .select(['a.skill AS skill', 'a.task_slug AS taskSlug', 'COUNT(*) AS count'])
    .andWhere('a.track = :track', { track })
    .andWhere('a.created_at >= UTC_TIMESTAMP() - INTERVAL 24 HOUR AND a.created_at <= UTC_TIMESTAMP()')
    .groupBy('a.skill').addGroupBy('a.task_slug').getRawMany()));
  const counts = {};
  for (const { skill, taskSlug, count } of rows.flat()) {
    const code = performanceTaskCode(skill, taskSlug, track);
    counts[code] = (counts[code] ?? 0) + Number(count);
  }
  return counts;
}

export function getSitePracticeActivity(track) {
  const safeTrack = track === 'core' ? 'core' : 'academic';
  return cachedRead(`site-practice:${safeTrack}`, () => readWithSchemaRecovery(() => readSitePracticeActivity(safeTrack), ensureAnalyticsSources));
}
