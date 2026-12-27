import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { hasDashboardPermission } from '../../shared/dashboardPermissions.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { isLoopbackAddress, normalizeClientIp } from '../../shared/requestNetwork.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { dateFromEpoch, getAccountPlan } from './userDirectoryData.js';
import { learningTables, recoverableLearningData, visibleLearningData } from '../learning-data/learningDataPolicy.js';

const schema = {
  auth: ['user_profiles'],
  practice: ['practice_attempts', 'practice_notes', 'community_answers', 'question_issue_reports'],
  mocks: ['mock_sessions', 'mock_responses', 'mock_score_reports', 'mock_issue_reports'],
  aiEval: ['ai_evaluations'],
  stats: ['daily_progress_stats'],
  billing: ['subscription_plans', 'user_subscriptions', 'payment_transactions', 'exam_voucher_orders'],
  notify: ['user_notifications', 'support_tickets'],
  promo: ['referral_profiles', 'referral_events', 'discount_redemptions'],
  logs: ['auth_security_logs', 'admin_audit_logs'],
};
const readiness = new Map();
const timestamp = (column) => `UNIX_TIMESTAMP(${column}) AS eventEpoch`;
const fullText = 'users.learning-content';
const mockReview = 'users.mock-review';
const billing = 'users.billing';
const support = 'users.support';
const skills = ['speaking', 'writing', 'reading', 'listening'];
const tracks = ['academic', 'core'];
const ticketStatuses = ['open', 'in_progress', 'resolved'];
const archives = { status: { current: 'r.trashed_at IS NULL', archived: 'r.trashed_at IS NOT NULL' } };
const mockScores = `LEFT JOIN mock_score_reports score ON score.id = (
  SELECT MAX(report.id) FROM mock_score_reports report WHERE report.session_id = r.id AND report.user_id = r.user_id
)`;
const planJoin = 'LEFT JOIN subscription_plans plan ON plan.plan_code = r.plan_code';
const planStatus = `CASE WHEN r.status = 'cancelled' THEN 'cancelled'
  WHEN r.status = 'expired' OR r.expires_at <= UTC_TIMESTAMP() THEN 'expired'
  WHEN r.starts_at > UTC_TIMESTAMP() THEN 'scheduled' ELSE 'active' END`;

const collections = new Map(Object.entries({
  practice: {
    domain: 'practice', table: 'practice_attempts', date: 'r.created_at', search: ['r.question_code', 'r.task_slug'],
    fields: 'r.track, r.skill, r.task_slug AS title, r.question_code AS reference, r.score_obtained AS score, r.score_max AS maxScore, r.duration_seconds AS duration, r.is_ai_scored AS aiScored',
    privateFields: 'r.response_text AS response', filters: { track: tracks, skill: skills },
  },
  mocks: {
    domain: 'mocks', table: 'mock_sessions', joins: mockScores, date: 'r.started_at', search: ['r.title', 'r.blueprint_code'],
    fields: 'r.title, r.track, r.status, r.mode, r.skill_section AS skill, r.blueprint_code AS reference, r.elapsed_seconds AS duration, r.completed_at AS completedAt, score.overall_score AS score',
    detail: 'score.speaking_score AS speaking, score.writing_score AS writing, score.reading_score AS reading, score.listening_score AS listening',
    privateFields: 'r.answers_json AS answers, r.exam_json IS NOT NULL AS managedMock, score.ai_feedback_json AS feedback, score.enabling_skills_json AS enablingSkills',
    contentPermission: mockReview,
    filters: { track: tracks, status: ['in_progress', 'completed', 'abandoned'] },
  },
  evaluations: {
    domain: 'aiEval', table: 'ai_evaluations', date: 'r.created_at', search: ['r.task_slug', 'r.source_ref_id'],
    fields: 'r.task_slug AS title, r.source_ref_id AS reference, r.source_type AS type, r.track, r.skill, r.overall_score AS score',
    detail: 'r.content_score AS content, r.pronunciation_score AS pronunciation, r.fluency_score AS fluency, r.grammar_score AS grammar, r.spelling_score AS spelling, r.vocabulary_score AS vocabulary, r.model_version AS model',
    privateFields: 'r.feedback_summary AS feedback, r.breakdown_json AS breakdown, r.recording_url AS recording',
    filters: { track: tracks, skill: skills, type: ['practice', 'mock'] },
  },
  progress: {
    domain: 'stats', table: 'daily_progress_stats', date: 'r.updated_at', order: 'r.stat_date DESC, r.id DESC',
    fields: `DATE_FORMAT(r.stat_date, '%Y-%m-%d') AS title, r.track, r.total_avg_score AS score,
      r.speaking_count + r.writing_count + r.reading_count + r.listening_count AS count`,
    detail: skills.flatMap((skill) => [`r.${skill}_count AS ${skill}Count`, `r.${skill}_seconds AS ${skill}Seconds`, `r.${skill}_avg AS ${skill}Average`]).join(', '),
    filters: { track: tracks },
  },
  notes: {
    domain: 'practice', table: 'practice_notes', date: 'r.updated_at', order: 'r.updated_at DESC, r.id DESC',
    permission: fullText, search: ['r.question_code'], fields: 'r.question_code AS title', detail: 'r.note_text AS message',
  },
  community: {
    domain: 'practice', table: 'community_answers', date: 'r.created_at', search: ['r.question_code'],
    fields: 'r.question_code AS title, r.likes_count AS count', detail: 'r.answer_text AS message',
  },
  subscriptions: {
    domain: 'billing', table: 'user_subscriptions', permission: billing, date: 'r.created_at', joins: planJoin,
    fields: `COALESCE(plan.name, r.plan_code) AS title, r.plan_code AS reference, ${planStatus} AS status, r.starts_at AS startsAt, r.expires_at AS expiresAt`,
    detail: 'r.status AS recordedStatus', search: ['r.plan_code'],
    filters: { status: Object.fromEntries(['active', 'scheduled', 'expired', 'cancelled'].map((status) => [status, `${planStatus} = '${status}'`])) },
  },
  payments: {
    domain: 'billing', table: 'payment_transactions', date: 'r.created_at', permission: billing, joins: planJoin,
    fields: 'COALESCE(plan.name, r.plan_code) AS title, r.plan_code AS planCode, r.provider, r.provider_ref AS reference, r.amount, r.currency, r.status, r.trashed_at AS archivedAt',
    search: ['r.plan_code', 'r.provider_ref', 'r.provider'], filters: { status: ['pending', 'paid', 'failed', 'refunded'], visibility: archives.status },
  },
  vouchers: {
    domain: 'billing', table: 'exam_voucher_orders', date: 'r.created_at', permission: billing,
    fields: 'r.exam_type AS title, r.country_code AS country, r.discount_pkr AS discount, r.status, r.trashed_at AS archivedAt',
    detail: 'r.voucher_code AS code', search: ['r.exam_type', 'r.voucher_code'], filters: { status: ['pending', 'issued', 'used', 'cancelled'], visibility: archives.status },
  },
  'discount-redemptions': {
    domain: 'promo', table: 'discount_redemptions', permission: billing, date: 'r.created_at',
    search: ['r.coupon_code', 'r.reference', 'r.promotion_name'],
    fields: "r.coupon_code AS title, r.promotion_name AS promotion, r.reference, r.amount_saved AS amount, r.currency, IF(r.voided_at IS NULL, 'confirmed', 'voided') AS status",
    detail: 'r.redeemed_at AS redeemedAt, r.source_type AS type, r.payment_id AS paymentId, r.offer_id AS offerId, r.discount_type AS discountType, r.discount_value AS discountValue, r.audience, r.total_limit AS totalLimit, r.per_user_limit AS perUserLimit, r.voided_at AS voidedAt, r.void_reason AS voidReason',
    filters: { status: { confirmed: 'r.voided_at IS NULL', voided: 'r.voided_at IS NOT NULL' } },
  },
  tickets: {
    domain: 'notify', table: 'support_tickets', permission: support, date: 'r.created_at', search: ['r.subject', 'r.category'],
    fields: 'r.subject AS title, r.category AS type, r.status', detail: 'r.description AS message', filters: { status: ticketStatuses },
  },
  'question-reports': {
    domain: 'practice', table: 'question_issue_reports', permission: support, date: 'r.created_at', search: ['r.question_code', 'r.reason'],
    fields: 'r.question_code AS title, r.status', detail: 'r.reason AS message', filters: { status: ['open', 'resolved'] },
  },
  'mock-reports': {
    domain: 'mocks', table: 'mock_issue_reports', permission: [support, mockReview], date: 'r.created_at', search: ['r.blueprint_code', 'r.issue_category'],
    fields: 'r.issue_category AS title, r.blueprint_code AS reference, r.status, r.session_id AS sessionId', detail: 'r.description AS message',
    filters: { status: ['open', 'resolved'] },
  },
  notifications: {
    domain: 'notify', table: 'user_notifications', permission: support, date: 'r.created_at', search: ['r.title'],
    fields: "r.title, r.category AS type, IF(r.is_read, 'read', 'unread') AS status", detail: 'r.body AS message',
    filters: { status: { read: 'r.is_read = 1', unread: 'r.is_read = 0' } },
  },
  referrals: {
    domain: 'promo', table: 'referral_events', permission: support, date: 'r.created_at',
    owner: '(r.referrer_user_id = ? OR r.referred_user_id = ?)', ownerArgs: ({ id }) => [id, id],
    fields: 'r.referrer_user_id AS referrerId, r.referred_user_id AS referredId, r.points_awarded AS count, r.status',
    filters: { status: ['pending', 'credited'] },
  },
  'sign-ins': {
    domain: 'logs', table: 'auth_security_logs', adminOnly: true, date: 'r.created_at', owner: 'r.email = ?',
    ownerArgs: ({ email }) => [email], fields: `r.event_type AS title, r.ip_address AS reference,
      JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(r.details_json), r.details_json, '{}'), '$.ipCapture')) AS ipStatus`, detail: 'r.user_agent AS client',
  },
  'admin-history': {
    domain: 'logs', table: 'admin_audit_logs', adminOnly: true, date: 'r.created_at',
    owner: `((r.target_type = 'users' AND r.target_key = ?)
      OR (r.target_type IN ('dashboard_roles', 'user_support_ticket')
        AND JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(r.details_json), r.details_json, '{}'), '$.userId')) = ?))`,
    ownerArgs: ({ id }) => [String(id), String(id)], fields: 'r.action AS title, r.admin_user_id AS actorId, r.target_type AS type, r.target_key AS reference',
    detail: 'r.details_json AS audit',
  },
}));

const additionalArchiveCollections = new Map(Object.entries({
  recordings: {
    domain: 'media', table: 'media_assets', date: 'r.created_at',
    owner: "r.owner_user_id = ? AND r.purpose = 'user_recording' AND r.file_url LIKE '/api/media/voice/%' AND r.purge_started_at IS NULL",
    fields: "COALESCE(NULLIF(r.original_name, ''), 'Voice recording') AS title",
    detail: 'r.file_url AS recording, r.duration_ms AS durationMs, r.byte_size AS byteSize, r.mime_type AS mimeType',
  },
  'voice-pitch': {
    domain: 'practice', table: 'voice_pitch_results', date: 'r.created_at',
    fields: "'Voice pitch check' AS title, r.score, r.session_id AS reference",
    detail: 'r.average_hz AS averageHz, r.min_hz AS minimumHz, r.max_hz AS maximumHz, r.average_dbfs AS averageDbfs, r.duration_ms AS durationMs, r.voiced_samples AS voicedSamples, r.clipped_samples AS clippedSamples',
  },
  'skill-progress': {
    domain: 'stats', table: 'skill_analytics_snapshots', date: 'r.updated_at',
    fields: 'r.period_key AS title, r.track', privateFields: 'r.metrics_json AS breakdown', filters: { track: tracks },
  },
  appearances: {
    domain: 'practice', table: 'question_appearances', date: 'r.exam_date',
    recordKey: "CONCAT(r.track, ':', r.question_id, ':', r.exam_date)",
    order: 'r.exam_date DESC, r.question_id DESC, r.track ASC',
    fields: 'r.task_slug AS title, r.track, r.skill, r.question_id AS reference',
    detail: "DATE_FORMAT(r.exam_date, '%Y-%m-%d') AS examDate", filters: { track: tracks, skill: skills },
  },
}));

async function read(domain, sql, parameters, table = null) {
  const key = table ?? domain;
  if (!readiness.has(key)) readiness.set(key, ensureTables(domain, table ? [table] : schema[domain]).catch((error) => {
    readiness.delete(key);
    throw error;
  }));
  await readiness.get(key);
  return (await getDataSource(domain)).query(sql, parameters);
}

export const workspaceCollection = (name) => collections.get(name);
export const isLearningWorkspaceCollection = collection => Object.hasOwn(learningTables, collection.table);
export const recoveryWorkspaceCollection = name => {
  const collection = additionalArchiveCollections.get(name) ?? workspaceCollection(name);
  return collection && isLearningWorkspaceCollection(collection) ? collection : null;
};

export async function getRecoveryWorkspaceCounts(account, recovery) {
  const names = [...collections.keys(), ...additionalArchiveCollections.keys()].filter(recoveryWorkspaceCollection);
  const counts = await Promise.all(names.map(async name => {
    const collection = recoveryWorkspaceCollection(name);
    const { table, domain } = collection;
    const { where, args } = filtersFor(collection, account, {}, recovery);
    const [row] = await read(domain, `SELECT COUNT(*) AS total FROM ${table} r WHERE ${where}`, args,
      schema[domain]?.includes(table) ? null : table);
    return [name, Number(row.total)];
  }));
  return Object.fromEntries(counts);
}

export function canReadWorkspaceCollection(actor, collection) {
  if (collection.adminOnly) return actor.role === 'superadmin';
  return [collection.permission || 'users'].flat().some((permission) => hasDashboardPermission(actor, permission));
}

export function canReadWorkspaceContent(actor, collection) {
  return hasDashboardPermission(actor, fullText) ||
    Boolean(collection.contentPermission && hasDashboardPermission(actor, collection.contentPermission));
}
function filtersFor(collection, account, filters, recovery) {
  const conditions = [collection.owner || 'r.user_id = ?'];
  const args = collection.ownerArgs ? collection.ownerArgs(account) : [account.id];
  if (recovery) {
    conditions.push('r.learning_reset_id = ?', recoverableLearningData(collection.table, 'r'));
    args.push(recovery.resetId, recovery.retainUntil);
  } else if (isLearningWorkspaceCollection(collection)) conditions.push(visibleLearningData(collection.table, 'r'));
  for (const [key, choices] of Object.entries(collection.filters || {})) {
    const value = filters[key];
    if (Array.isArray(choices) && choices.includes(value)) {
      conditions.push(`r.${key === 'type' ? 'source_type' : key} = ?`);
      args.push(value);
    } else if (typeof value === 'string' && Object.hasOwn(choices, value) && !Array.isArray(choices)) {
      conditions.push(choices[value]);
    }
  }
  const search = typeof filters.search === 'string' ? filters.search.trim().slice(0, 120) : '';
  if (search && collection.search) {
    const contains = collection.search.map((column) => `LOCATE(?, ${column}) > 0`);
    args.push(...collection.search.map(() => search));
    const id = Number(search.replace(/^#/, ''));
    if (/^#?\d+$/.test(search) && id > 0 && id <= 0xffffffff) {
      conditions.push(`(r.id = ? OR ${contains.join(' OR ')})`);
      args.splice(args.length - contains.length, 0, id);
    } else conditions.push(`(${contains.join(' OR ')})`);
  }
  return { where: conditions.join(' AND '), args };
}

function formatWorkspaceRecord({ eventEpoch, ...row }, table) {
  if (table === 'auth_security_logs') {
    const recordedIp = row.reference;
    row.reference = normalizeClientIp(recordedIp);
    if (row.reference) row.ipStatus = null;
    else if (isLoopbackAddress(recordedIp)) row.ipStatus = 'proxy_only';
    else if (row.ipStatus !== 'proxy_missing') row.ipStatus = 'not_recorded';
  }
  return { ...row, date: dateFromEpoch(eventEpoch) };
}

export async function listWorkspaceRecords(collection, account, filters, recovery = null) {
  const { table, domain, joins = '', fields, date, order = 'r.id DESC', recordKey = 'r.id' } = collection;
  const schemaTable = schema[domain]?.includes(table) ? null : table;
  const { where, args } = filtersFor(collection, account, filters, recovery);
  const pageSize = [10, 20, 50].includes(Number(filters.pageSize)) ? Number(filters.pageSize) : 20;
  const requestedPage = Math.max(1, Math.trunc(Number(filters.page)) || 1);
  const [{ total: count }] = await read(domain, `SELECT COUNT(*) AS total FROM ${table} r WHERE ${where}`, args, schemaTable);
  const total = Number(count);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, requestedPage);
  const rows = total ? await read(domain, `SELECT ${recordKey} AS id, ${fields}, ${timestamp(date)} FROM ${table} r ${joins}
    WHERE ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, [...args, pageSize, (page - 1) * pageSize], schemaTable) : [];
  return { items: rows.map((row) => formatWorkspaceRecord(row, table)), total, totalPages, page, pageSize };
}

export async function readWorkspaceRecord(collection, account, recordId, includeContent, recovery = null) {
  const { table, domain, joins = '', fields, date, recordKey = 'r.id' } = collection;
  const schemaTable = schema[domain]?.includes(table) ? null : table;
  const { where, args } = filtersFor(collection, account, {}, recovery);
  const columns = [fields, collection.detail, includeContent && collection.privateFields, timestamp(date)].filter(Boolean).join(', ');
  const [row] = await read(domain, `SELECT ${recordKey} AS id, ${columns} FROM ${table} r ${joins}
    WHERE ${where} AND ${recordKey} = ?`, [...args, recordId], schemaTable);
  if (!row) return null;
  const { recording, audit, managedMock, ...result } = formatWorkspaceRecord(row, table);
  for (const field of ['answers', 'breakdown', 'enablingSkills']) {
    if (field in result) result[field] = parseJsonColumn(result[field]);
  }
  if (includeContent && table === 'mock_sessions' && Number(managedMock)) {
    const retention = recovery ? ` AND ${recoverableLearningData(table, 's')}` : '';
    const params = [recordId, account.id, recovery?.resetId ?? 0];
    if (recovery) params.push(recovery.retainUntil);
    const saved = await read('mocks', `SELECT a.ordinal,
      JSON_REMOVE(a.response_json, '$.audioBase64', '$.audioMimeType', '$.recordingUrl') AS answer,
      JSON_CONTAINS_PATH(a.response_json, 'one', '$.audioBase64', '$.recordingUrl') AS hasAudio
      FROM mock_responses a JOIN mock_sessions s ON s.id = a.session_id
      WHERE a.session_id = ? AND s.user_id = ? AND s.learning_reset_id = ?${retention} ORDER BY a.ordinal`, params);
    result.answers = saved.map(({ ordinal, answer, hasAudio }) => ({
      question: Number(ordinal) + 1, ...parseJsonColumn(answer, {}), ...(Number(hasAudio) && { recordedAudio: true }),
    }));
  }
  if (table === 'mock_sessions' && 'feedback' in result) result.feedback = parseJsonColumn(result.feedback, result.feedback);
  if (audit) {
    const { addedRoleIds, removedRoleIds, previousStatus, status } = parseJsonColumn(audit, {}) || {};
    result.addedRoles = Array.isArray(addedRoleIds) ? addedRoleIds.filter(Number.isSafeInteger) : undefined;
    result.removedRoles = Array.isArray(removedRoleIds) ? removedRoleIds.filter(Number.isSafeInteger) : undefined;
    result.previousStatus = ticketStatuses.includes(previousStatus) ? previousStatus : undefined;
    result.newStatus = ticketStatuses.includes(status) ? status : undefined;
  }
  if (recording) result.hasRecording = Boolean(voiceAssetKey(recording, account.id));
  return result;
}

function voiceAssetKey(recording, userId) {
  const key = typeof recording === 'string' && /^\/api\/media\/voice\/(voice_(\d+)_[a-f\d]{20})$/i.exec(recording);
  return key && Number(key[2]) === userId ? key[1] : null;
}

export async function getWorkspaceRecordingKey(userId, recordId, recovery = null, collectionId = 'evaluations') {
  if (collectionId === 'recordings' && recovery) {
    const collection = recoveryWorkspaceCollection(collectionId);
    const { where, args } = filtersFor(collection, { id: userId }, {}, recovery);
    const [row] = await read('media', `SELECT r.file_url AS recording FROM media_assets r WHERE ${where} AND r.id = ?`,
      [...args, recordId], 'media_assets');
    return voiceAssetKey(row?.recording, userId);
  }
  const retention = recovery ? ` AND ${recoverableLearningData('ai_evaluations')}` : '';
  const params = [recordId, userId, recovery?.resetId ?? 0];
  if (recovery) params.push(recovery.retainUntil);
  const [row] = await read('aiEval', `SELECT recording_url AS recording FROM ai_evaluations
    WHERE id = ? AND user_id = ? AND learning_reset_id = ?${retention}`, params);
  return voiceAssetKey(row?.recording, userId);
}

export async function getRecoveryMockRecording(account, sessionId, questionNumber, recovery) {
  const [row] = await read('mocks', `SELECT a.response_json AS response FROM mock_responses a
    JOIN mock_sessions s ON s.id = a.session_id
    WHERE s.id = ? AND a.ordinal = ? AND s.user_id = ? AND s.learning_reset_id = ?
      AND ${recoverableLearningData('mock_sessions', 's')}`,
  [sessionId, questionNumber - 1, account.id, recovery.resetId, recovery.retainUntil]);
  const response = parseJsonColumn(row?.response, {});
  return { key: voiceAssetKey(response?.recordingUrl, account.id), base64: response?.audioBase64, mime: response?.audioMimeType };
}

export async function getWorkspaceOverview(account, actor, learningTransition) {
  const { id } = account;
  const queries = await Promise.allSettled([
    read('auth', `SELECT active_track AS track, target_score AS targetScore, exam_countdown_at AS examDate, preferred_language AS language
      FROM user_profiles WHERE user_id = ?`, [id]),
    learningTransition ? [] : read('practice', `SELECT track, COUNT(*) AS attempts, SUM(duration_seconds) AS seconds, MAX(UNIX_TIMESTAMP(created_at)) AS lastEpoch
      FROM practice_attempts WHERE user_id = ? AND ${visibleLearningData('practice_attempts')} GROUP BY track`, [id]),
    learningTransition ? [] : read('mocks', `SELECT track, COUNT(*) AS mocks, SUM(status = 'completed') AS completed, SUM(status = 'in_progress') AS inProgress
      FROM mock_sessions WHERE user_id = ? AND ${visibleLearningData('mock_sessions')} GROUP BY track`, [id]),
    hasDashboardPermission(actor, support) && read('notify', "SELECT COUNT(*) AS total FROM support_tickets WHERE user_id = ? AND status <> 'resolved'", [id]),
    hasDashboardPermission(actor, billing) && getAccountPlan(id),
    hasDashboardPermission(actor, support) && read('promo', 'SELECT referral_code AS code, points_balance AS points, total_invited AS invited FROM referral_profiles WHERE user_id = ?', [id]),
  ]);
  const [profile, practice, mocks, tickets, plan, referrals] = queries.map((result) => result.value);
  return {
    profile: profile?.[0] ?? null,
    tracks: tracks.map((track) => {
      const stats = practice?.find((row) => row.track === track);
      const sessions = mocks?.find((row) => row.track === track);
      return {
        track,
        attempts: practice && Number(stats?.attempts ?? 0), seconds: practice && Number(stats?.seconds ?? 0),
        lastActivity: dateFromEpoch(stats?.lastEpoch),
        mocks: mocks && Number(sessions?.mocks ?? 0), completed: mocks && Number(sessions?.completed ?? 0),
        inProgress: mocks && Number(sessions?.inProgress ?? 0),
      };
    }),
    ...(hasDashboardPermission(actor, support) && { openTickets: tickets ? Number(tickets[0].total) : null, referrals: referrals?.[0] ?? null }),
    ...(hasDashboardPermission(actor, billing) && { plan: plan ?? null }),
    unavailable: ['exam preferences', 'practice', 'mocks', 'tickets', 'billing', 'referrals'].filter((_, index) => queries[index].status === 'rejected'),
  };
}

export async function changeWorkspaceTicket(userId, ticketId, actorId, { previousStatus, status }) {
  if (!ticketStatuses.includes(status) || !ticketStatuses.includes(previousStatus) || status === previousStatus) return 'invalid';
  const result = await read('notify', 'UPDATE support_tickets SET status = ? WHERE id = ? AND user_id = ? AND status = ?',
    [status, ticketId, userId, previousStatus]);
  if (!result.affectedRows) {
    const [ticket] = await read('notify', 'SELECT id FROM support_tickets WHERE id = ? AND user_id = ?', [ticketId, userId]);
    return ticket ? 'conflict' : 'missing';
  }
  await writeAdminAuditLog({ adminUserId: actorId, action: 'update_user_ticket_status', targetType: 'user_support_ticket',
    targetKey: String(ticketId), details: { userId, previousStatus, status } }).catch((error) => {
    console.error('[NinetyPTE Support] Could not write ticket status audit:', error.code || error.name);
  });
  return 'updated';
}
