import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { LEARNING_RECOVERY_REASON_LIMIT } from '../../shared/learningRetention.js';
import { SUPPORT_CASE_BIN_STATES, SUPPORT_CASE_DATE_FIELDS, SUPPORT_CASE_REASONS, SUPPORT_CASE_STATUSES, SUPPORT_CASE_TYPES, SUPPORT_CASE_VIEWS, SUPPORT_LIMITS,
  SUPPORT_QUOTA_METRICS, SUPPORT_QUOTA_PERIODS, isSupportQuotaRange, supportDay, supportQuotaRange } from '../../shared/supportWorkspace.js';
import { requireAuth } from '../auth/auth.middleware.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { readSupportConnection } from '../ui-control/uiControl.model.js';
import { readSupportPerformance, saveSupportQuota } from './supportPerformance.model.js';
import {
  addSupportCaseNote, changeCaseRetention, findAgentCandidate, listSupportAgents, listSupportCases, readSupportCase, referSupportCaseRecovery,
  saveSupportCase, setSupportDailyTotal, supportError, updateSupportAgentTarget,
} from './support.model.js';

const router = Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
}, requireAuth);

function adminOnly(req, res, next) {
  return req.user.role === 'superadmin' ? next() : sendError(res, 'ApexPanel administrator access is required.', 403);
}

function readId(value) {
  const id = readCommerceRecordId(value);
  if (!id) throw supportError('Choose a valid support record.');
  return id;
}

function readNumber(value, label, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) throw supportError(`Enter a valid ${label}.`);
  return value;
}

function readText(value, label, max, required = false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string') throw supportError(`Enter a valid ${label}.`);
  const text = value.trim();
  if (text.length > max || (required && !text)) throw supportError(`Enter a ${label} of up to ${max} characters.`);
  return text;
}

function readCalendarDay(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) throw supportError('Choose a valid date.');
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw supportError('Choose a valid date.');
  return value;
}

function readDay(value) {
  const day = readCalendarDay(value);
  if (day > supportDay()) throw supportError('Choose today or an earlier date.');
  return day;
}

function validateQuotaRange(range) {
  if (!isSupportQuotaRange(range)) throw supportError(`Choose a date range of up to ${SUPPORT_LIMITS.quotaDays} days.`);
}

function readEnum(value, options, label) {
  if (!options.includes(value)) throw supportError(`Choose a valid ${label}.`);
  return value;
}

function readRecoveryReferral(value) {
  return {
    kind: readEnum(value?.kind, ['profile', 'learning'], 'recovery type'),
    reason: readText(value?.reason, 'recovery reason', LEARNING_RECOVERY_REASON_LIMIT, true),
  };
}

function audit(req, action, target, details) {
  writeAdminAuditLog({ adminUserId: req.user.id, action, targetType: 'support_workspace',
    targetKey: String(target), details, ipAddress: req.ip }).catch(() => {});
}

router.get('/connection', adminOnly, asyncHandler(async (_req, res) => sendSuccess(res, await readSupportConnection())));

router.get('/workspace', asyncHandler(async (req, res) => {
  const day = req.query.day === undefined ? supportDay() : readDay(req.query.day);
  const [agents, connection] = await Promise.all([listSupportAgents(req.user, day), readSupportConnection()]);
  return sendSuccess(res, { day, today: supportDay(), agents, connected: Boolean(connection.chatUrl) });
}));

router.get('/performance', asyncHandler(async (req, res) => {
  const from = readCalendarDay(req.query.from ?? supportDay());
  const to = readCalendarDay(req.query.to ?? from);
  validateQuotaRange({ startsOn: from, endsOn: to });
  const agentId = req.query.agentId ? readId(req.query.agentId) : null;
  return sendSuccess(res, await readSupportPerformance(req.user, agentId, from, to));
}));

function writeQuota(editing) {
  return asyncHandler(async (req, res) => {
    const { metric, period, anchor, endsOn, target, version } = req.body ?? {};
    const agentId = readId(req.params.id);
    const quotaId = editing ? readId(req.params.quotaId) : null;
    const quotaPeriod = readEnum(period, SUPPORT_QUOTA_PERIODS, 'quota period');
    const range = supportQuotaRange(quotaPeriod, readCalendarDay(anchor), quotaPeriod === 'custom' ? readCalendarDay(endsOn) : null);
    readCalendarDay(range.startsOn);
    readCalendarDay(range.endsOn);
    validateQuotaRange(range);
    const fields = { ...range, period: quotaPeriod, metric: readEnum(metric, SUPPORT_QUOTA_METRICS, 'quota metric'),
      target: readNumber(target, 'quota target', 1, SUPPORT_LIMITS.quotaTarget) };
    const saved = await saveSupportQuota(req.user, agentId, quotaId, {
      ...fields, ...(editing && { version: readNumber(version, 'quota version', 0, 0xffffffff) }),
    });
    audit(req, editing ? 'update_support_quota' : 'assign_support_quota', saved.id, { agentId, ...fields });
    return sendSuccess(res, saved, 'Support quota saved.', editing ? 200 : 201);
  });
}

router.post('/agents/:id/quotas', adminOnly, writeQuota(false));
router.patch('/agents/:id/quotas/:quotaId', adminOnly, writeQuota(true));

router.get('/agent-candidate', adminOnly, asyncHandler(async (req, res) => {
  const email = readText(req.query.email, 'account email', SUPPORT_LIMITS.email, true).toLowerCase();
  if (!emailPattern.test(email)) return sendError(res, 'Enter a valid account email.');
  return sendSuccess(res, await findAgentCandidate(email));
}));

router.patch('/agents/:id', adminOnly, asyncHandler(async (req, res) => {
  const { dailyTarget, active, version } = req.body ?? {};
  if (active !== undefined) return sendError(res, 'Manage agent access in Roles.');
  const agent = await updateSupportAgentTarget(readId(req.params.id), {
    dailyTarget: readNumber(dailyTarget, 'daily target', 1, SUPPORT_LIMITS.target),
    version: readNumber(version, 'record version', 0, 0xffffffff),
  });
  audit(req, 'update_support_agent_target', agent.userId, { dailyTarget });
  return sendSuccess(res, agent, 'Daily target updated.');
}));

router.put('/agents/:id/daily-total', adminOnly, asyncHandler(async (req, res) => {
  const agentId = readId(req.params.id);
  const { day, resolvedTotal } = req.body ?? {};
  const total = await setSupportDailyTotal(agentId, readDay(day), resolvedTotal === null ? null
    : readNumber(resolvedTotal, 'resolved chat total', 0, SUPPORT_LIMITS.dailyTotal), req.user.id);
  audit(req, 'set_support_daily_total', agentId, { day, resolvedTotal });
  return sendSuccess(res, total, 'Daily total updated.');
}));

router.get('/cases', asyncHandler(async (req, res) => {
  const { status, kind, reasonCode, agent, search, view, binState, dateField, from, to, sort } = req.query;
  const page = req.query.page === undefined ? 1 : readNumber(readId(req.query.page), 'page', 1, 0xffffffff);
  const pageSize = req.query.pageSize === undefined ? 25 : readNumber(readId(req.query.pageSize), 'page size', 1, 50);
  const filters = {
    page, pageSize,
    view: readEnum(view ?? 'active', SUPPORT_CASE_VIEWS, 'case view'),
    binState: binState ? readEnum(binState, SUPPORT_CASE_BIN_STATES, 'Recycle Bin stage') : null,
    status: status ? readEnum(status, SUPPORT_CASE_STATUSES, 'status') : null,
    kind: kind ? readEnum(kind, SUPPORT_CASE_TYPES, 'case type') : null,
    reasonCode: reasonCode ? readEnum(reasonCode, Object.keys(SUPPORT_CASE_REASONS), 'case reason') : null,
    agent: agent && req.user.role === 'superadmin' ? (agent === 'unassigned' ? agent : readId(agent)) : null,
    search: readText(search, 'search term', 120),
    dateField: readEnum(dateField ?? 'updated', SUPPORT_CASE_DATE_FIELDS, 'date field'),
    from: from ? readDay(from) : null,
    to: to ? readDay(to) : null,
    sort: readEnum(sort ?? 'newest', ['newest', 'oldest'], 'sort order'),
  };
  if (filters.from && filters.to && filters.from > filters.to) return sendError(res, 'Choose an end date on or after the start date.');
  return sendSuccess(res, await listSupportCases(req.user, filters));
}));

router.get('/cases/:id', asyncHandler(async (req, res) => {
  return sendSuccess(res, await readSupportCase(req.user, readId(req.params.id), req.query.before ? readId(req.query.before) : null));
}));

function writeCase(editing) {
  return asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const { agentIds, contactEmail, contactPhone, description, kind, reasonCode, reference, resolution, resolvedOn,
      status, title, customerName, version, confirmedStatus, statusReason, recovery } = body;
    if (agentIds !== undefined && (!Array.isArray(agentIds) || agentIds.length > SUPPORT_LIMITS.caseAssignees)) {
      return sendError(res, `Choose up to ${SUPPORT_LIMITS.caseAssignees} agents.`);
    }
    const assignees = agentIds && [...new Set(agentIds.map(readId))];
    const email = readText(contactEmail, 'customer email', SUPPORT_LIMITS.email);
    if (email && !emailPattern.test(email)) return sendError(res, 'Enter a valid customer email.');
    const tawkReference = readText(reference, 'Tawk reference', SUPPORT_LIMITS.reference);
    if (recovery !== undefined && (!email || !tawkReference)) return sendError(res, 'Enter the account email and verified Tawk conversation reference.');
    const caseStatus = readEnum(status, SUPPORT_CASE_STATUSES, 'case status');
    const details = {
      agentIds: assignees,
      kind: readEnum(kind, SUPPORT_CASE_TYPES, 'case type'),
      reasonCode: reasonCode === undefined ? undefined : readEnum(reasonCode, Object.keys(SUPPORT_CASE_REASONS), 'case reason'),
      status: caseStatus,
      title: readText(title, 'case subject', SUPPORT_LIMITS.title, true),
      customerName: readText(customerName, 'customer name', SUPPORT_LIMITS.customerName, true),
      customerEmail: email || null,
      customerPhone: readText(contactPhone, 'customer phone', SUPPORT_LIMITS.phone) || null,
      reference: tawkReference || null,
      description: readText(description, 'case summary', SUPPORT_LIMITS.description, true),
      resolution: caseStatus === 'resolved' ? readText(resolution, 'resolution summary', SUPPORT_LIMITS.resolution, true) : null,
      resolvedOn: caseStatus === 'resolved' && resolvedOn ? readDay(resolvedOn) : null,
      ...(recovery !== undefined && { recovery: readRecoveryReferral(recovery) }),
      ...(editing && { version: readNumber(version, 'record version', 0, 0xffffffff), confirmedStatus,
        statusReason: readText(statusReason, 'status change reason', SUPPORT_LIMITS.statusReason) }),
    };
    const saved = await saveSupportCase(req.user, editing ? readId(req.params.id) : null, details);
    return sendSuccess(res, saved, saved.referred ? 'Case sent to Recovery.' : editing ? 'Case updated.' : 'Case created.', editing ? 200 : 201);
  });
}

router.post('/cases', writeCase(false));
router.patch('/cases/:id', writeCase(true));
router.post('/cases/:id/retention', asyncHandler(async (req, res) => {
  const { action, confirmed, version, reason } = req.body ?? {};
  if (confirmed !== true) return sendError(res, 'Confirm this case action first.');
  const result = await changeCaseRetention(req.user, readId(req.params.id), {
    action,
    version: readNumber(version, 'record version', 0, 0xffffffff),
    reason: action === 'trash' || action === 'request_deletion'
      ? readText(reason, 'deletion reason', SUPPORT_LIMITS.trashReason, action === 'trash') : '',
  });
  if (req.user.role === 'superadmin') audit(req, `support_case_${action}`, result.id, { retentionState: result.retentionState });
  return sendSuccess(res, result);
}));
router.post('/cases/:id/notes', asyncHandler(async (req, res) => {
  const note = readText(req.body?.note, 'internal note', SUPPORT_LIMITS.note, true);
  return sendSuccess(res, await addSupportCaseNote(req.user, readId(req.params.id), note), 'Internal note added.', 201);
}));

router.post('/cases/:id/recovery', asyncHandler(async (req, res) => {
  const recovery = readRecoveryReferral(req.body);
  return sendSuccess(res, await referSupportCaseRecovery(req.user, readId(req.params.id), recovery), 'Sent to Recovery.', 201);
}));

export default router;
