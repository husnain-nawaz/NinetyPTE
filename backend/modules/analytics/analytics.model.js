import { getPool } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';

const getStatsPool = () => getPool('stats');

/**
 * Ensures analytics & daily progress snapshot tables exist inside `u340392193_npte_stats`.
 */
export async function ensureStatsTables() {
  const pool = getStatsPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS daily_progress_stats (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id INT UNSIGNED NOT NULL,
      stat_date DATE NOT NULL,
      track ENUM('academic', 'core') NOT NULL DEFAULT 'academic',
      speaking_count INT UNSIGNED NOT NULL DEFAULT 0,
      speaking_seconds INT UNSIGNED NOT NULL DEFAULT 0,
      speaking_avg DECIMAL(5,2) NOT NULL DEFAULT 0,
      writing_count INT UNSIGNED NOT NULL DEFAULT 0,
      writing_seconds INT UNSIGNED NOT NULL DEFAULT 0,
      writing_avg DECIMAL(5,2) NOT NULL DEFAULT 0,
      reading_count INT UNSIGNED NOT NULL DEFAULT 0,
      reading_seconds INT UNSIGNED NOT NULL DEFAULT 0,
      reading_avg DECIMAL(5,2) NOT NULL DEFAULT 0,
      listening_count INT UNSIGNED NOT NULL DEFAULT 0,
      listening_seconds INT UNSIGNED NOT NULL DEFAULT 0,
      listening_avg DECIMAL(5,2) NOT NULL DEFAULT 0,
      total_avg_score DECIMAL(5,2) NOT NULL DEFAULT 0,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_user_date_track (user_id, stat_date, track)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS skill_analytics_snapshots (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id INT UNSIGNED NOT NULL,
      track ENUM('academic', 'core') NOT NULL DEFAULT 'academic',
      period_key VARCHAR(32) NOT NULL,
      metrics_json LONGTEXT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_user_track_period (user_id, track, period_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

export async function getUserDashboardStats(userId, track = 'academic') {
  const pool = getStatsPool();
  const safeTrack = track === 'core' ? 'core' : 'academic';
  const [dailyRows] = await pool.query(
    `SELECT stat_date AS statDate, speaking_count AS speakingCount, speaking_seconds AS speakingSeconds, speaking_avg AS speakingAvg,
            writing_count AS writingCount, writing_seconds AS writingSeconds, writing_avg AS writingAvg,
            reading_count AS readingCount, reading_seconds AS readingSeconds, reading_avg AS readingAvg,
            listening_count AS listeningCount, listening_seconds AS listeningSeconds, listening_avg AS listeningAvg,
            total_avg_score AS totalAvgScore, updated_at AS updatedAt
     FROM daily_progress_stats
     WHERE user_id = ? AND track = ?
     ORDER BY stat_date DESC
     LIMIT 30`,
    [userId, safeTrack]
  );

  const [snapshots] = await pool.query(
    `SELECT period_key AS periodKey, metrics_json AS metrics, updated_at AS updatedAt
     FROM skill_analytics_snapshots
     WHERE user_id = ? AND track = ?`,
    [userId, safeTrack]
  );

  return {
    track: safeTrack,
    dailyProgress: dailyRows,
    snapshots: snapshots.map((row) => ({ ...row, metrics: parseJsonColumn(row.metrics, {}) })),
  };
}

export async function recordDailyProgress(userId, payload) {
  const pool = getStatsPool();
  const statDate = payload.statDate || new Date().toISOString().slice(0, 10);
  const track = payload.track === 'core' ? 'core' : 'academic';

  await pool.query(
    `INSERT INTO daily_progress_stats (user_id, stat_date, track, speaking_count, speaking_seconds, speaking_avg, writing_count, writing_seconds, writing_avg, reading_count, reading_seconds, reading_avg, listening_count, listening_seconds, listening_avg, total_avg_score)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       speaking_count = VALUES(speaking_count),
       speaking_seconds = VALUES(speaking_seconds),
       speaking_avg = VALUES(speaking_avg),
       writing_count = VALUES(writing_count),
       writing_seconds = VALUES(writing_seconds),
       writing_avg = VALUES(writing_avg),
       reading_count = VALUES(reading_count),
       reading_seconds = VALUES(reading_seconds),
       reading_avg = VALUES(reading_avg),
       listening_count = VALUES(listening_count),
       listening_seconds = VALUES(listening_seconds),
       listening_avg = VALUES(listening_avg),
       total_avg_score = VALUES(total_avg_score)`,
    [
      userId,
      statDate,
      track,
      Number(payload.speakingCount) || 0,
      Number(payload.speakingSeconds) || 0,
      Number(payload.speakingAvg) || 0,
      Number(payload.writingCount) || 0,
      Number(payload.writingSeconds) || 0,
      Number(payload.writingAvg) || 0,
      Number(payload.readingCount) || 0,
      Number(payload.readingSeconds) || 0,
      Number(payload.readingAvg) || 0,
      Number(payload.listeningCount) || 0,
      Number(payload.listeningSeconds) || 0,
      Number(payload.listeningAvg) || 0,
      Number(payload.totalAvgScore) || 0,
    ]
  );

  if (payload.metrics) {
    await pool.query(
      `INSERT INTO skill_analytics_snapshots (user_id, track, period_key, metrics_json)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE metrics_json = VALUES(metrics_json)`,
      [userId, track, payload.periodKey || 'all_time', serializeJsonParam(payload.metrics, {})]
    );
  }

  return { statDate, track };
}

const SLUG_TO_ANALYTICS_CODE = {
  academic: {
    'read-aloud': 'RA',
    'repeat-sentence': 'RS',
    'describe-image': 'DI',
    'retell-lecture': 'RL',
    'answer-short-question': 'ASQ',
    'summarize-group-discussion': 'SGD',
    'respond-to-a-situation': 'RTS',
    'summarize-written-text': 'SWT',
    'write-essay': 'WE',
    'reading-writing-fill-in-the-blanks': 'FIB(D)',
    'multiple-choice-multiple': null, // resolved with skill prefix below
    'reorder-paragraphs': 'RO',
    'fill-in-the-blanks': null, // resolved with skill prefix below
    'multiple-choice-single': null, // resolved with skill prefix below
    'summarize-spoken-text': 'SST',
    'highlight-correct-summary': 'HCS',
    'select-missing-word': 'SMW',
    'highlight-incorrect-words': 'HIW',
    'write-from-dictation': 'WFD',
  },
  core: {
    'read-aloud': 'RA',
    'repeat-sentence': 'RS',
    'describe-image': 'DI',
    'answer-short-question': 'ASQ',
    'respond-to-a-situation': 'RTS',
    'summarize-written-text': 'PC:SWT',
    'write-email': 'PC:WEM',
    'reading-writing-fill-in-the-blanks': 'PC:FIB(D)',
    'multiple-choice-multiple': null,
    'reorder-paragraphs': 'RO',
    'fill-in-the-blanks': null,
    'multiple-choice-single': null,
    'summarize-spoken-text': 'PC:SST',
    'select-missing-word': 'SMW',
    'highlight-incorrect-words': 'HIW',
    'write-from-dictation': 'WFD',
  },
};

function resolveTaskChartCode(track, skill, taskSlug) {
  const safeTrack = track === 'core' ? 'core' : 'academic';
  const cleanSkill = String(skill || '').toLowerCase();
  const slug = String(taskSlug || '').toLowerCase();
  if (slug === 'multiple-choice-multiple') return cleanSkill === 'listening' ? 'L:MCM' : 'R:MCM';
  if (slug === 'multiple-choice-single') return cleanSkill === 'listening' ? 'L:MCS' : 'R:MCS';
  if (slug === 'fill-in-the-blanks') return cleanSkill === 'listening' ? 'FIB' : 'FIB(DD)';
  return SLUG_TO_ANALYTICS_CODE[safeTrack][slug] || slug.toUpperCase();
}

function formatMMSS(totalSec) {
  const safe = Math.max(0, Math.round(Number(totalSec) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatShortDate(dateObj) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(dateObj.getUTCDate()).padStart(2, '0');
  const mon = months[dateObj.getUTCMonth()];
  const yr = String(dateObj.getUTCFullYear()).slice(-2);
  return `${day} ${mon}, ${yr}`;
}

function formatLongDate(dateObj) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(dateObj.getUTCDate()).padStart(2, '0');
  const mon = months[dateObj.getUTCMonth()];
  const yr = dateObj.getUTCFullYear();
  return `${day} ${mon}, ${yr}`;
}

function toLocalDateKey(rawDate, offsetMs = 0) {
  const ms = new Date(rawDate).getTime();
  if (!Number.isFinite(ms)) return '';
  return new Date(ms + offsetMs).toISOString().slice(0, 10);
}

function computeBestStreak(dateKeys = []) {
  if (!dateKeys.length) return 0;
  const sorted = [...new Set(dateKeys)].sort();
  let best = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i += 1) {
    const prevMs = Date.parse(`${sorted[i - 1]}T00:00:00Z`);
    const curMs = Date.parse(`${sorted[i]}T00:00:00Z`);
    if (curMs - prevMs === 86400000) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 1;
    }
  }
  return best;
}

function parseTimeframeDays(timeframe = 'Last 30 days') {
  const lower = String(timeframe || '').toLowerCase();
  if (lower.includes('1 day')) return 1;
  if (lower.includes('7')) return 7;
  if (lower.includes('15')) return 15;
  if (lower.includes('60')) return 60;
  return 30;
}

async function safeQuery(poolKey, sql, params = []) {
  try {
    const [rows] = await getPool(poolKey).query(sql, params);
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

/**
 * Computes live portal-wide Home & Performance Analytics directly from question bank,
 * AI evaluations, and mock test databases with zero dummy numbers.
 */
export async function getRealtimePortalAnalytics(
  userId,
  {
    track = 'academic',
    timeframe = 'Last 30 days',
    questionFilter = 'All Questions',
    homeTimeframe = 'All',
    todayDate = '',
    tzOffsetMin = 0,
  } = {}
) {
  const safeTrack = track === 'core' ? 'core' : 'academic';
  const qPoolKey = safeTrack === 'core' ? 'qCore' : 'qAcad';
  const offsetMs = Number.isFinite(Number(tzOffsetMin)) ? -Number(tzOffsetMin) * 60000 : 0;
  const now = new Date(Date.now() + offsetMs);
  const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(String(todayDate || ''))
    ? String(todayDate)
    : now.toISOString().slice(0, 10);

  const [questionRows, evalRows, community24Rows, blueprintRows, mockSessionRows] = await Promise.all([
    safeQuery(
      qPoolKey,
      `SELECT id, question_code AS questionCode, skill, task_slug AS taskSlug,
              is_prediction AS isPrediction, created_at AS createdAt
       FROM questions WHERE is_active = 1`
    ),
    safeQuery(
      'aiEval',
      `SELECT id, source_type AS sourceType, source_ref_id AS sourceRefId, skill, task_slug AS taskSlug,
              overall_score AS overallScore, breakdown_json AS breakdown, created_at AS createdAt
       FROM ai_evaluations
       WHERE user_id = ? AND track = ?
       ORDER BY created_at ASC`,
      [userId, safeTrack]
    ),
    safeQuery(
      'aiEval',
      `SELECT skill, task_slug AS taskSlug, COUNT(*) AS cnt
       FROM ai_evaluations
       WHERE track = ? AND created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 24 HOUR)
       GROUP BY skill, task_slug`,
      [safeTrack]
    ),
    safeQuery(
      'mockCatalog',
      `SELECT mode, COUNT(*) AS total
       FROM mock_blueprints
       WHERE track = ? AND is_active = 1
       GROUP BY mode`,
      [safeTrack]
    ),
    safeQuery(
      'mocks',
      `SELECT mode, COUNT(*) AS done
       FROM mock_sessions
       WHERE user_id = ? AND track = ? AND status = 'completed'
       GROUP BY mode`,
      [userId, safeTrack]
    ),
  ]);

  const fourteenDaysAgoMs = now.getTime() - 14 * 86400000;
  const questionMetaByRef = new Map();
  const totalBySkill = { speaking: 0, writing: 0, reading: 0, listening: 0 };
  const totalBySlug = {};
  let predictionTotal = 0;

  for (const q of questionRows) {
    const sk = String(q.skill || '').toLowerCase();
    const slug = String(q.taskSlug || '').toLowerCase();
    const isPrediction = Boolean(q.isPrediction);
    const createdMs = new Date(q.createdAt).getTime();
    const isNew = Number.isFinite(createdMs) && createdMs >= fourteenDaysAgoMs;

    if (totalBySkill[sk] !== undefined) totalBySkill[sk] += 1;
    totalBySlug[slug] = (totalBySlug[slug] || 0) + 1;
    if (isPrediction) predictionTotal += 1;

    const meta = { skill: sk, taskSlug: slug, isPrediction, isNew };
    if (q.questionCode) questionMetaByRef.set(String(q.questionCode), meta);
    if (q.id != null) questionMetaByRef.set(String(q.id), meta);
  }

  // Parse evaluation records once
  const parsedEvals = evalRows.map((row) => {
    const breakdown = parseJsonColumn(row.breakdown, {}) || {};
    const createdMs = new Date(row.createdAt).getTime();
    const dateKey = toLocalDateKey(row.createdAt, offsetMs);
    const durationSec = Math.max(0, Math.round(Number(breakdown.durationSeconds) || 0));
    const qMeta = questionMetaByRef.get(String(row.sourceRefId || ''));
    return {
      id: row.id,
      sourceType: row.sourceType || 'practice',
      sourceRefId: String(row.sourceRefId || ''),
      skill: String(row.skill || '').toLowerCase(),
      taskSlug: String(row.taskSlug || '').toLowerCase(),
      overallScore: Number(row.overallScore) || 0,
      durationSec,
      createdMs: Number.isFinite(createdMs) ? createdMs : now.getTime(),
      dateKey,
      isPrediction: Boolean(qMeta?.isPrediction),
      isNew: Boolean(qMeta?.isNew),
    };
  });

  // Home Today's Progress
  const todayEvals = parsedEvals.filter((e) => e.dateKey === todayKey);
  const skillKeys = ['speaking', 'writing', 'reading', 'listening'];
  const todaysSkills = {};
  let todayScoreSum = 0;
  let todayDurationSum = 0;

  for (const sk of skillKeys) {
    const rows = todayEvals.filter((e) => e.skill === sk);
    const count = rows.length;
    const scoreSum = rows.reduce((acc, r) => acc + r.overallScore, 0);
    const secSum = rows.reduce((acc, r) => acc + r.durationSec, 0);
    const avg = count > 0 ? Math.round(scoreSum / count) : 0;
    todayScoreSum += scoreSum;
    todayDurationSum += secSum;
    todaysSkills[sk] = {
      practiced: count,
      avgScoreNum: avg,
      avgScore: `${avg}/90`,
      scorePct: Math.round((avg / 90) * 100),
      totalSeconds: secSum,
      time: formatMMSS(secSum),
    };
  }

  const todayTotalCount = todayEvals.length;
  const todayAvgScoreNum = todayTotalCount > 0 ? Math.round(todayScoreSum / todayTotalCount) : 0;
  const todayAvgTimeSec = todayTotalCount > 0 ? Math.round(todayDurationSum / todayTotalCount) : 0;

  const todayByTaskSlug = {};
  for (const ev of todayEvals) {
    todayByTaskSlug[ev.taskSlug] = (todayByTaskSlug[ev.taskSlug] || 0) + 1;
  }

  // Home Timeframe distinct practiced counts
  const homeCutoffMs =
    homeTimeframe === 'Weekly'
      ? now.getTime() - 7 * 86400000
      : homeTimeframe === 'Monthly'
        ? now.getTime() - 30 * 86400000
        : 0;
  const homePracticeEvals = parsedEvals.filter(
    (e) => e.sourceType === 'practice' && (!homeCutoffMs || e.createdMs >= homeCutoffMs)
  );

  const practicedBySkillSets = {
    speaking: new Set(),
    writing: new Set(),
    reading: new Set(),
    listening: new Set(),
  };
  const practicedBySlugSets = {};
  const practicedPredictionSet = new Set();

  for (const ev of homePracticeEvals) {
    if (!ev.sourceRefId) continue;
    if (practicedBySkillSets[ev.skill]) practicedBySkillSets[ev.skill].add(ev.sourceRefId);
    if (!practicedBySlugSets[ev.taskSlug]) practicedBySlugSets[ev.taskSlug] = new Set();
    practicedBySlugSets[ev.taskSlug].add(ev.sourceRefId);
    if (ev.isPrediction) practicedPredictionSet.add(ev.sourceRefId);
  }

  const homeDoneBySlug = {};
  for (const [slug, set] of Object.entries(practicedBySlugSets)) {
    homeDoneBySlug[slug] = set.size;
  }

  const topSummaryCounts = {
    predictions: {
      count: predictionTotal,
      done: practicedPredictionSet.size,
      pct: predictionTotal > 0 ? Math.min(100, Math.round((practicedPredictionSet.size / predictionTotal) * 100)) : 0,
    },
    speaking: {
      count: totalBySkill.speaking,
      done: practicedBySkillSets.speaking.size,
      pct: totalBySkill.speaking > 0 ? Math.min(100, Math.round((practicedBySkillSets.speaking.size / totalBySkill.speaking) * 100)) : 0,
    },
    writing: {
      count: totalBySkill.writing,
      done: practicedBySkillSets.writing.size,
      pct: totalBySkill.writing > 0 ? Math.min(100, Math.round((practicedBySkillSets.writing.size / totalBySkill.writing) * 100)) : 0,
    },
    reading: {
      count: totalBySkill.reading,
      done: practicedBySkillSets.reading.size,
      pct: totalBySkill.reading > 0 ? Math.min(100, Math.round((practicedBySkillSets.reading.size / totalBySkill.reading) * 100)) : 0,
    },
    listening: {
      count: totalBySkill.listening,
      done: practicedBySkillSets.listening.size,
      pct: totalBySkill.listening > 0 ? Math.min(100, Math.round((practicedBySkillSets.listening.size / totalBySkill.listening) * 100)) : 0,
    },
  };

  // Real Mock Test Totals & Completed
  const blueprintTotals = {};
  for (const r of blueprintRows) blueprintTotals[r.mode] = Number(r.total) || 0;
  const sessionDone = {};
  for (const r of mockSessionRows) sessionDone[r.mode] = Number(r.done) || 0;
  const mockTests = {
    full: { done: sessionDone.full || 0, total: blueprintTotals.full || 0 },
    sectional: { done: sessionDone.sectional || 0, total: blueprintTotals.sectional || 0 },
    timed_sectional: { done: sessionDone.timed_sectional || 0, total: blueprintTotals.timed_sectional || 0 },
  };

  // Analytics Graph Timeline & Filtered Aggregates
  const tfDays = parseTimeframeDays(timeframe);
  const tfCutoffMs = now.getTime() - tfDays * 86400000;
  const matchesQuestionFilter = (item) => {
    if (questionFilter === 'Prediction') return item.isPrediction;
    if (questionFilter === 'New') return item.isNew;
    return true;
  };

  const filteredQuestions = questionRows.filter((q) => {
    const createdMs = new Date(q.createdAt).getTime();
    return matchesQuestionFilter({
      isPrediction: Boolean(q.isPrediction),
      isNew: Number.isFinite(createdMs) && createdMs >= fourteenDaysAgoMs,
    });
  });

  const filteredTotalBySkill = { Speaking: 0, Writing: 0, Reading: 0, Listening: 0 };
  for (const q of filteredQuestions) {
    const label = `${String(q.skill || '').charAt(0).toUpperCase()}${String(q.skill || '').slice(1).toLowerCase()}`;
    if (filteredTotalBySkill[label] !== undefined) filteredTotalBySkill[label] += 1;
  }

  const tfEvals = parsedEvals.filter((e) => e.createdMs >= tfCutoffMs && matchesQuestionFilter(e));
  const scoresAgg = {};
  const timesByCode = {};
  const skillStats = {};

  for (const ev of tfEvals) {
    const code = resolveTaskChartCode(safeTrack, ev.skill, ev.taskSlug);
    if (!scoresAgg[code]) scoresAgg[code] = { sum: 0, count: 0 };
    scoresAgg[code].sum += ev.overallScore;
    scoresAgg[code].count += 1;
    timesByCode[code] = (timesByCode[code] || 0) + ev.durationSec;
  }

  const scoresByCode = {};
  for (const [code, agg] of Object.entries(scoresAgg)) {
    scoresByCode[code] = agg.count > 0 ? Math.round(agg.sum / agg.count) : 0;
  }

  for (const sk of skillKeys) {
    const label = `${sk.charAt(0).toUpperCase()}${sk.slice(1)}`;
    const rows = tfEvals.filter((e) => e.skill === sk);
    const uniqueRefs = new Set(rows.map((r) => r.sourceRefId).filter(Boolean));
    const avg = rows.length > 0 ? Math.round(rows.reduce((acc, r) => acc + r.overallScore, 0) / rows.length) : 0;
    const totalSec = rows.reduce((acc, r) => acc + r.durationSec, 0);
    skillStats[label] = {
      score: avg,
      attempted: uniqueRefs.size,
      totalQuestions: filteredTotalBySkill[label] || 0,
      timeFormatted: formatMMSS(totalSec),
    };
  }

  // Timeline series (always real dates ending today)
  let timelineDates = [];
  const seriesBySkill = { Speaking: [], Writing: [], Reading: [], Listening: [] };
  const startDayObj = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (tfDays - 1)));
  const rangeLabel = `${formatLongDate(startDayObj)} to ${formatLongDate(now)}`;

  if (tfDays === 1) {
    const hourBuckets = ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00'];
    timelineDates = hourBuckets;
    const todayRows = parsedEvals.filter((e) => e.dateKey === todayKey);
    for (const sk of skillKeys) {
      const label = `${sk.charAt(0).toUpperCase()}${sk.slice(1)}`;
      seriesBySkill[label] = hourBuckets.map((_, idx) => {
        const minH = idx * 4;
        const maxH = (idx + 1) * 4;
        const bucketRows = todayRows.filter((r) => {
          if (r.skill !== sk) return false;
          const hr = new Date(r.createdMs).getUTCHours();
          return hr >= minH && hr < maxH;
        });
        return bucketRows.length > 0
          ? Math.round(bucketRows.reduce((a, b) => a + b.overallScore, 0) / bucketRows.length)
          : 0;
      });
    }
  } else {
    const bucketSize = tfDays === 60 ? 6 : 1;
    const bucketCount = Math.ceil(tfDays / bucketSize);
    const buckets = Array.from({ length: bucketCount }, (_, i) => {
      const endOffset = (bucketCount - 1 - i) * bucketSize;
      const startOffset = endOffset + bucketSize - 1;
      const endDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - endOffset));
      const startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - startOffset));
      return {
        label: formatShortDate(endDate),
        startKey: startDate.toISOString().slice(0, 10),
        endKey: endDate.toISOString().slice(0, 10),
      };
    });
    timelineDates = buckets.map((b) => b.label);
    for (const sk of skillKeys) {
      const label = `${sk.charAt(0).toUpperCase()}${sk.slice(1)}`;
      seriesBySkill[label] = buckets.map((bucket) => {
        const bucketRows = parsedEvals.filter(
          (r) => r.skill === sk && r.dateKey >= bucket.startKey && r.dateKey <= bucket.endKey
        );
        return bucketRows.length > 0
          ? Math.round(bucketRows.reduce((a, b) => a + b.overallScore, 0) / bucketRows.length)
          : 0;
      });
    }
  }

  // Last 24 Hours Community Practice Counts
  const communityCountsByCode = {};
  for (const row of community24Rows) {
    const code = resolveTaskChartCode(safeTrack, row.skill, row.taskSlug);
    communityCountsByCode[code] = (communityCountsByCode[code] || 0) + (Number(row.cnt) || 0);
  }

  // Streak & active calendar days
  const practicedDateKeys = [...new Set(parsedEvals.map((e) => e.dateKey).filter(Boolean))].sort();
  const bestStreakDays = computeBestStreak(practicedDateKeys);

  return {
    track: safeTrack,
    todayKey,
    lastUpdatedLabel: formatLongDate(now),
    topSummaryCounts,
    todaysSkills,
    todayAverageScore: `${todayAvgScoreNum}/90`,
    todayAverageScoreNum: todayAvgScoreNum,
    todayAverageTime: formatMMSS(todayAvgTimeSec),
    todayAverageTimeSec: todayAvgTimeSec,
    todayTotalCount,
    todayByTaskSlug,
    homeDoneBySlug,
    totalBySlug,
    mockTests,
    bestStreakDays,
    practicedDateKeys,
    analytics: {
      timeframe,
      questionFilter,
      timeline: { rangeLabel, dates: timelineDates, seriesBySkill },
      scoresByCode,
      timesByCode,
      skillStats,
      communityCountsByCode,
    },
  };
}
