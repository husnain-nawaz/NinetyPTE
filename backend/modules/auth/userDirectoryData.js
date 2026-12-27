import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';
import { listBlockedLearningOwners } from '../learning-data/learningDataAccess.js';

const tables = {
  practice: ['practice_attempts'],
  mocks: ['mock_sessions', 'mock_score_reports'],
  billing: ['subscription_plans', 'user_subscriptions', 'payment_transactions', 'exam_voucher_orders'],
};
const ready = new Map();
const tracks = ['core', 'academic'];
const week = 7 * 24 * 60 * 60 * 1000;
// Mock completion is a UTC DATETIME while started_at is a MySQL TIMESTAMP.
const mockActivityEpoch = "COALESCE(TIMESTAMPDIFF(SECOND, '1970-01-01', m.completed_at), UNIX_TIMESTAMP(m.started_at))";

export const dateFromEpoch = (seconds) => seconds == null ? null : new Date(Number(seconds) * 1000);

async function query(domain, sql, params) {
  if (!ready.has(domain)) {
    ready.set(domain, ensureTables(domain, tables[domain]).catch((error) => {
      ready.delete(domain);
      throw error;
    }));
  }
  await ready.get(domain);
  return (await getDataSource(domain)).query(sql, params);
}

const placeholders = (ids) => ids.map(() => '?').join(', ');

async function learningSummaries(ids) {
  const blocked = new Set(await listBlockedLearningOwners(ids));
  const visible = ids.filter(id => !blocked.has(Number(id)));
  const summaries = new Map(ids.map((id) => [id, { tracks: [], lastActivityAt: null }]));
  if (!visible.length) return summaries;
  const users = placeholders(visible);
  const groups = await Promise.all([
    query('practice', `SELECT user_id, track, MAX(UNIX_TIMESTAMP(created_at)) AS lastActivityEpoch FROM practice_attempts
      WHERE user_id IN (${users}) AND ${visibleLearningData('practice_attempts')} GROUP BY user_id, track`, visible),
    query('mocks', `SELECT user_id, track, MAX(${mockActivityEpoch}) AS lastActivityEpoch FROM mock_sessions m
      WHERE status = 'completed' AND user_id IN (${users}) AND ${visibleLearningData('mock_sessions', 'm')} GROUP BY user_id, track`, visible),
  ]);
  for (const { user_id, track, lastActivityEpoch } of groups.flat()) {
    const summary = summaries.get(user_id);
    const lastActivityAt = dateFromEpoch(lastActivityEpoch);
    if (!summary.tracks.includes(track)) summary.tracks.push(track);
    if (!summary.lastActivityAt || lastActivityAt > summary.lastActivityAt) summary.lastActivityAt = lastActivityAt;
  }
  return summaries;
}

async function planSummaries(ids, now) {
  const rows = await query('billing', `WITH subscriptions AS (
    SELECT s.id, s.user_id, s.plan_code, s.starts_at, s.expires_at,
      CASE
        WHEN s.status = 'cancelled' THEN 'cancelled'
        WHEN s.status = 'expired' OR s.expires_at <= ? THEN 'expired'
        WHEN s.starts_at > ? THEN 'scheduled'
        ELSE 'active'
      END AS effective_status
    FROM user_subscriptions s WHERE s.user_id IN (${placeholders(ids)})
  ), ranked AS (
    SELECT subscriptions.*, ROW_NUMBER() OVER (
      PARTITION BY user_id
      ORDER BY CASE effective_status WHEN 'active' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END,
        CASE WHEN effective_status = 'scheduled' THEN starts_at END ASC, starts_at DESC, id DESC
    ) AS row_number_within_user
    FROM subscriptions
  )
  SELECT r.user_id, r.plan_code AS code, p.name, r.effective_status AS status,
    r.starts_at AS startsAt, r.expires_at AS expiresAt
  FROM ranked r LEFT JOIN subscription_plans p ON p.plan_code = r.plan_code
  WHERE r.row_number_within_user = 1`, [now, now, ...ids]);
  const plans = new Map(ids.map((id) => [id, { status: 'free' }]));
  for (const { user_id, ...plan } of rows) plans.set(user_id, plan);
  return plans;
}

export async function getDirectorySummaries(ids, includeBilling, now) {
  if (!ids.length) return {};
  const [learning, plans] = await Promise.allSettled([
    learningSummaries(ids),
    includeBilling ? planSummaries(ids, now) : undefined,
  ]);
  return {
    learning: learning.value,
    plans: plans.value,
    unavailable: [learning.status === 'rejected' && 'learning', plans.status === 'rejected' && 'billing'].filter(Boolean),
  };
}

export async function matchDirectorySegment(ids, segment, now) {
  if (segment === 'plan-expiring') {
    const plans = await planSummaries(ids, now);
    return new Set(ids.filter((id) => {
      const plan = plans.get(id);
      return plan.status === 'active' && plan.expiresAt.getTime() <= now.getTime() + week;
    }));
  }
  if (segment === 'payment-pending') {
    const rows = await query('billing', `SELECT DISTINCT user_id FROM payment_transactions
      WHERE user_id IN (${placeholders(ids)}) AND status = 'pending' AND trashed_at IS NULL`, ids);
    return new Set(rows.map(({ user_id }) => user_id));
  }
  const blocked = new Set(await listBlockedLearningOwners(ids));
  const visible = ids.filter(id => !blocked.has(Number(id)));
  const rows = visible.length ? await query('practice', `SELECT DISTINCT user_id FROM practice_attempts
    WHERE user_id IN (${placeholders(visible)}) AND ${visibleLearningData('practice_attempts')}`, visible) : [];
  const practiced = new Set(rows.map(({ user_id }) => user_id));
  return new Set(ids.filter((id) => !practiced.has(id)));
}

export async function getAccountLearning(id) {
  return Promise.all(tracks.map(async (track) => {
    const [attempts, mocks] = await Promise.all([
      query('practice', `SELECT id, skill, task_slug AS task, question_code AS questionCode,
        score_obtained AS score, score_max AS maxScore, is_ai_scored AS aiScored, UNIX_TIMESTAMP(created_at) AS savedEpoch
        FROM practice_attempts WHERE user_id = ? AND track = ? AND ${visibleLearningData('practice_attempts')} ORDER BY created_at DESC, id DESC LIMIT 8`, [id, track]),
      query('mocks', `SELECT m.id, m.title, m.mode, ${mockActivityEpoch} AS completedEpoch,
        r.overall_score AS score, r.speaking_score AS speaking, r.writing_score AS writing,
        r.reading_score AS reading, r.listening_score AS listening
        FROM mock_sessions m LEFT JOIN mock_score_reports r ON r.id = (
          SELECT MAX(report.id) FROM mock_score_reports report
          WHERE report.session_id = m.id AND report.user_id = m.user_id
        )
        WHERE m.user_id = ? AND m.track = ? AND m.status = 'completed' AND ${visibleLearningData('mock_sessions', 'm')}
        ORDER BY completedEpoch DESC, m.id DESC LIMIT 8`, [id, track]),
    ]);
    return {
      track,
      attempts: attempts.map(({ savedEpoch, ...attempt }) => ({ ...attempt, savedAt: dateFromEpoch(savedEpoch) })),
      mocks: mocks.map(({ completedEpoch, ...mock }) => ({ ...mock, completedAt: dateFromEpoch(completedEpoch) })),
    };
  }));
}

export async function getAccountPlan(id) {
  return (await planSummaries([id], new Date())).get(id);
}

export async function getRecoverySubscriptionHistory(id, requestedPage, replacementId) {
  const pageSize = 10;
  const ids = [id, replacementId || id];
  const [plan, [count]] = await Promise.all([
    getAccountPlan(replacementId || id),
    query('billing', 'SELECT COUNT(*) AS total FROM user_subscriptions WHERE user_id IN (?, ?)', ids),
  ]);
  const total = Number(count.total);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const items = total ? await query('billing', `SELECT s.id, s.plan_code AS code, p.name, s.starts_at AS startsAt,
      s.expires_at AS expiresAt, UNIX_TIMESTAMP(s.created_at) AS createdEpoch,
      CASE WHEN s.status = 'cancelled' THEN 'cancelled'
        WHEN s.status = 'expired' OR s.expires_at <= UTC_TIMESTAMP() THEN 'expired'
        WHEN s.starts_at > UTC_TIMESTAMP() THEN 'scheduled' ELSE 'active' END AS status
    FROM user_subscriptions s LEFT JOIN subscription_plans p ON p.plan_code = s.plan_code
    WHERE s.user_id IN (?, ?) ORDER BY s.id DESC LIMIT ? OFFSET ?`, [...ids, pageSize, (page - 1) * pageSize]) : [];
  return { plan, total, page, totalPages, items: items.map(({ createdEpoch, ...row }) => ({ ...row, createdAt: dateFromEpoch(createdEpoch) })) };
}

export async function getAccountBilling(id) {
  const [plan, payments, vouchers] = await Promise.all([
    getAccountPlan(id),
    query('billing', `SELECT id, plan_code AS planCode, provider, amount, currency, status, UNIX_TIMESTAMP(created_at) AS createdEpoch,
      trashed_at AS archivedAt FROM payment_transactions WHERE user_id = ?
      ORDER BY created_at DESC, id DESC LIMIT 10`, [id]),
    query('billing', `SELECT id, exam_type AS exam, country_code AS country, voucher_code AS code, status,
      UNIX_TIMESTAMP(created_at) AS createdEpoch, trashed_at AS archivedAt FROM exam_voucher_orders WHERE user_id = ?
      ORDER BY created_at DESC, id DESC LIMIT 10`, [id]),
  ]);
  const withCreatedAt = ({ createdEpoch, ...record }) => ({ ...record, createdAt: dateFromEpoch(createdEpoch) });
  return { plan, payments: payments.map(withCreatedAt), vouchers: vouchers.map(withCreatedAt) };
}
