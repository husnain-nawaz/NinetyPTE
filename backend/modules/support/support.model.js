import { In } from 'typeorm';
import { isPortalRestricted } from '../../shared/accountAccess.js';
import { nextSupportDate, SUPPORT_CASE_BIN_STATES, SUPPORT_CASE_REASONS, supportDay, supportDayBoundary } from '../../shared/supportWorkspace.js';
import { User } from '../auth/user.entity.js';
import { ensureResetSchema } from '../learning-data/learningDataReset.js';
import { getCaseRecoveryReferral, referLearningRecovery } from '../learning-data/learningRecoveryQueue.js';
import { getSupportSource } from './supportAccess.js';
import { SupportAgent, SupportCase, SupportCaseCollaborator, SupportCaseEvent, SupportDailyTotal } from './support.entities.js';

const writeLock = { mode: 'pessimistic_write' };
const accountColumns = {
  id: true, name: true, email: true, role: true, deletedAt: true, dashboardRestricted: true, dashboardRestrictedUntil: true,
};
const historyPageSize = 25;
const caseDateColumns = { updated: 'updatedAt', created: 'createdAt', resolved: 'resolvedOn', trashed: 'trashedAt' };
const agentRemovalActivity = 'Removed from the agent’s Recycle Bin';

export function supportError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function accountAvailable(account) {
  return account?.role === 'student' && !account.deletedAt && !isPortalRestricted({
    access: { dashboard: { restricted: account.dashboardRestricted, until: account.dashboardRestrictedUntil } },
  }, 'dashboard');
}

async function readAccount(manager, id, lock) {
  return manager.getRepository(User).findOne({ select: accountColumns, where: { id }, ...(lock && { lock }) });
}

export async function requireSupportAgent(manager, user, lock) {
  if (user.role === 'superadmin') return;
  if (isPortalRestricted(user, 'dashboard')) throw supportError('Your ApexPanel access is restricted.', 403);
  const agent = await manager.getRepository(SupportAgent).findOne({
    where: { userId: user.id }, ...(lock && { lock }),
  });
  if (!agent?.active) throw supportError('An active support assignment is required.', 403);
}

function checkVersion(record, version) {
  if (record.version !== version) throw supportError('This record changed. Reload it and try again.', 409);
}

export async function findAgentCandidate(email) {
  const { manager } = await getSupportSource();
  const account = await manager.getRepository(User).findOne({ select: accountColumns, where: { email } });
  if (!accountAvailable(account)) throw supportError('Eligible NinetyPTE account not found.', 404);
  const agent = await manager.getRepository(SupportAgent).findOneBy({ userId: account.id });
  return { id: account.id, name: account.name, email: account.email, enrolled: Boolean(agent) };
}

export async function setSupportAgentAssignment(manager, userId, active, { dailyTarget = 0, version } = {}) {
  const agents = manager.getRepository(SupportAgent);
  const agent = await agents.findOne({ where: { userId }, lock: writeLock });
  if (version !== undefined) {
    if (!agent) throw supportError('Support agent not found.', 404);
    checkVersion(agent, version);
  }
  if ((agent?.active ?? false) === active) return false;
  if (active && !accountAvailable(await readAccount(manager, userId))) {
    throw supportError('Choose an account with ApexPanel access available.', 409);
  }
  if (agent) await agents.update({ userId }, { active, version: agent.version + 1 });
  else await agents.insert({ userId, dailyTarget, active });
  return true;
}

export async function updateSupportAgentTarget(userId, { dailyTarget, version }) {
  const source = await getSupportSource();
  return source.transaction(async (manager) => {
    const agents = manager.getRepository(SupportAgent);
    const agent = await agents.findOne({ where: { userId }, lock: writeLock });
    if (!agent) throw supportError('Support agent not found.', 404);
    checkVersion(agent, version);
    await agents.update({ userId }, { dailyTarget, version: version + 1 });
    return { userId, dailyTarget };
  });
}

export async function setSupportDailyTotal(agentId, day, resolvedTotal, updatedBy) {
  const source = await getSupportSource();
  return source.transaction(async (manager) => {
    const agent = await manager.getRepository(SupportAgent).findOne({ where: { userId: agentId }, lock: writeLock });
    if (!agent) throw supportError('Support agent not found.', 404);
    const totals = manager.getRepository(SupportDailyTotal);
    if (resolvedTotal === null) await totals.delete({ agentId, day });
    else await totals.upsert({ agentId, day, resolvedTotal, updatedBy }, ['agentId', 'day']);
    return { agentId, day, resolvedTotal };
  });
}

export async function listSupportAgents(user, day) {
  const source = await getSupportSource();
  await requireSupportAgent(source.manager, user);
  const agentId = user.role === 'superadmin' ? null : user.id;
  const agentsQuery = supportAgentAccounts(source).addSelect('account.email', 'email')
    .addSelect('agent.dailyTarget', 'dailyTarget').addSelect('agent.version', 'version');
  const recordedQuery = source.getRepository(SupportCase).createQueryBuilder('record')
    .select('record.resolvedAgentId', 'agentId').addSelect('COUNT(*)', 'total')
    .where("record.kind = 'chat' AND record.status = 'resolved' AND record.resolvedOn = :day AND record.resolvedAgentId IS NOT NULL", { day })
    .andWhere("record.retentionState = 'active'")
    .groupBy('record.resolvedAgentId');
  if (agentId) {
    agentsQuery.where('agent.userId = :agentId', { agentId });
    recordedQuery.andWhere('record.resolvedAgentId = :agentId', { agentId });
  }
  const [agents, recorded, manual] = await Promise.all([
    agentsQuery.getRawMany(), recordedQuery.getRawMany(),
    source.getRepository(SupportDailyTotal).findBy({ day, ...(agentId && { agentId }) }),
  ]);
  const recordedTotals = new Map(recorded.map((row) => [Number(row.agentId), Number(row.total)]));
  const manualTotals = new Map(manual.map((row) => [row.agentId, row.resolvedTotal]));
  return agents.map((row) => {
    const userId = Number(row.userId);
    const active = Boolean(Number(row.active));
    const recordedTotal = recordedTotals.get(userId) ?? 0;
    const manualTotal = manualTotals.get(userId) ?? null;
    return {
      userId, name: row.name || `Account #${userId}`, email: row.email || '', active,
      available: active && rosterAccountAvailable(row),
      dailyTarget: Number(row.dailyTarget), version: Number(row.version), recordedTotal, manualTotal,
      resolvedTotal: manualTotal ?? recordedTotal,
    };
  });
}

function supportAgentAccounts(source) {
  return source.getRepository(SupportAgent).createQueryBuilder('agent')
    .leftJoin(User, 'account', 'account.id = agent.userId')
    .select('account.name', 'name').addSelect('agent.userId', 'userId').addSelect('agent.active', 'active')
    .addSelect('account.role', 'role').addSelect('account.deletedAt', 'deletedAt')
    .addSelect('account.dashboardRestricted', 'dashboardRestricted').addSelect('account.dashboardRestrictedUntil', 'dashboardRestrictedUntil')
    .orderBy('agent.active', 'DESC').addOrderBy('account.name', 'ASC').addOrderBy('agent.userId', 'ASC');
}

function rosterAccountAvailable(row) {
  return accountAvailable({ ...row, dashboardRestricted: Boolean(Number(row.dashboardRestricted)) });
}

const canAssignCase = (user) => user.role === 'superadmin';

const caseMembership = `(supportCase.createdBy = :memberId OR supportCase.agentId = :memberId OR EXISTS (
  SELECT 1 FROM support_case_collaborators collaborator WHERE collaborator.case_id = supportCase.id AND collaborator.agent_id = :memberId
))`;

async function caseAssignmentIds(manager, cases) {
  const assignments = new Map(cases.map(({ id, agentId, createdBy }) => [Number(id), new Set([Number(agentId ?? createdBy)])]));
  if (!assignments.size) return assignments;
  const collaborators = await manager.getRepository(SupportCaseCollaborator).find({
    where: { caseId: In([...assignments.keys()]) }, order: { agentId: 'ASC' },
  });
  for (const { caseId, agentId } of collaborators) assignments.get(caseId).add(agentId);
  return assignments;
}

async function caseAssigneeNames(manager, ids) {
  if (!ids.length) return new Map();
  const accounts = await manager.getRepository(User).find({ where: { id: In(ids) }, select: { id: true, name: true } });
  return new Map(accounts.map(({ id, name }) => [id, name]));
}

const describeAssignee = (id, names) => ({ id, name: names.get(id) || `Account #${id}` });

function caseQuery(source, user) {
  const query = source.getRepository(SupportCase).createQueryBuilder('supportCase');
  if (user.role !== 'superadmin') {
    query.where(caseMembership, { memberId: user.id }).andWhere(`(supportCase.retentionState IN ('active', 'recycle_bin') OR (
      supportCase.retentionState = 'admin_review' AND supportCase.agentBinDismissals IS NOT NULL
      AND JSON_CONTAINS(supportCase.agentBinDismissals, :memberJson) = 0
    ))`, { memberJson: String(user.id) });
  }
  return query;
}

async function latestRemovalRequests(source, cases) {
  const ids = cases.filter(({ retentionState }) => retentionState === 'admin_review' || retentionState === 'final_bin').map(({ id }) => id);
  if (!ids.length) return new Map();

  const events = source.getRepository(SupportCaseEvent);
  // Only include requests made since the case entered its current deletion cycle.
  const latest = events.createQueryBuilder('request').select('MAX(request.id)')
    .innerJoin(SupportCase, 'ticket', 'ticket.id = request.caseId AND request.createdAt >= ticket.trashedAt')
    .where('request.caseId IN (:...ids) AND request.kind = :kind AND request.body LIKE :body',
      { ids, kind: 'activity', body: `${agentRemovalActivity}%` })
    .groupBy('request.caseId');
  const requests = await events.createQueryBuilder('event').leftJoin(User, 'author', 'author.id = event.authorId')
    .select('event.caseId', 'caseId').addSelect('event.authorId', 'authorId')
    .addSelect('author.name', 'authorName').addSelect('event.createdAt', 'createdAt')
    .where(`event.id IN (${latest.getQuery()})`, latest.getParameters()).getRawMany();
  return new Map(requests.map(({ caseId, ...request }) => [Number(caseId), request]));
}

export async function listSupportCases(user, filters) {
  const source = await getSupportSource();
  return source.transaction('REPEATABLE READ', (manager) => readCasePage(manager, user, filters));
}

async function readCasePage(manager, user, { page: requestedPage, pageSize, view, binState, status, kind, reasonCode, agent, search, dateField, from, to, sort }) {
  await requireSupportAgent(manager, user);
  const query = caseQuery(manager, user);
  const isAdmin = user.role === 'superadmin';
  const inRecycleBin = view === 'recycle_bin';
  const states = inRecycleBin ? SUPPORT_CASE_BIN_STATES : ['active'];
  query.andWhere('supportCase.retentionState IN (:...states)', { states });
  if (isAdmin && inRecycleBin && binState) query.andWhere('supportCase.retentionState = :binState', { binState });
  if (status) query.andWhere('supportCase.status = :status', { status });
  if (kind) query.andWhere('supportCase.kind = :kind', { kind });
  if (reasonCode) query.andWhere('supportCase.reasonCode = :reasonCode', { reasonCode });
  if (isAdmin && agent === 'unassigned') query.andWhere('COALESCE(supportCase.agentId, supportCase.createdBy) IS NULL');
  else if (isAdmin && agent) query.andWhere(caseMembership, { memberId: agent });
  if (search) query.andWhere(`LOCATE(:search, CONCAT_WS(' ', supportCase.id, supportCase.title, supportCase.customerName,
    supportCase.customerEmail, supportCase.customerPhone, supportCase.reference)) > 0`, { search });
  const dateColumn = `supportCase.${caseDateColumns[dateField]}`;
  const isDateOnly = dateField === 'resolved';
  if (from) query.andWhere(`${dateColumn} >= :from`, { from: isDateOnly ? from : supportDayBoundary(from) });
  if (to) query.andWhere(`${dateColumn} ${isDateOnly ? '<=' : '<'} :to`, { to: isDateOnly ? to : supportDayBoundary(nextSupportDate(to)) });
  const direction = sort === 'oldest' ? 'ASC' : 'DESC';
  const total = await query.getCount();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const items = total ? await query.select([
    'supportCase.id AS id', 'supportCase.kind AS kind', 'supportCase.status AS status', 'supportCase.title AS title',
    'supportCase.reasonCode AS reasonCode',
    'supportCase.customerName AS customerName', 'supportCase.agentId AS agentId', 'supportCase.updatedAt AS updatedAt',
    'supportCase.retentionState AS retentionState', 'supportCase.createdAt AS createdAt',
    'supportCase.resolvedOn AS resolvedOn', 'supportCase.trashedAt AS trashedAt', 'supportCase.createdBy AS createdBy',
  ]).orderBy(dateColumn, direction).addOrderBy('supportCase.id', direction)
    .offset((page - 1) * pageSize).limit(pageSize).getRawMany() : [];
  const [assignments, requests] = await Promise.all([
    caseAssignmentIds(manager, items), isAdmin && inRecycleBin ? latestRemovalRequests(manager, items) : null,
  ]);
  const names = await caseAssigneeNames(manager, [...new Set([...assignments.values()].flatMap((ids) => [...ids]))]);
  return {
    items: items.map(({ createdBy: _creator, ...item }) => {
      const assignees = [...assignments.get(Number(item.id))].map((id) => describeAssignee(id, names));
      return {
        ...item, assignees, agentId: assignees[0].id, agentName: assignees[0].name, collaboratorCount: assignees.length - 1,
        ...(requests && { removalRequest: requests.get(Number(item.id)) ?? null }),
      };
    }),
    page, pageSize, total, totalPages, hasMore: page < totalPages,
  };
}

export async function readSupportCase(user, id, before) {
  const source = await getSupportSource();
  await requireSupportAgent(source.manager, user);
  const record = await caseQuery(source, user).andWhere('supportCase.id = :id', { id }).getOne();
  if (!record) throw supportError('Support case not found.', 404);
  const query = source.getRepository(SupportCaseEvent).createQueryBuilder('event')
    .leftJoin(User, 'author', 'author.id = event.authorId')
    .select('event.id', 'id').addSelect('event.kind', 'kind').addSelect('event.body', 'body')
    .addSelect('event.createdAt', 'createdAt').addSelect('event.authorId', 'authorId').addSelect('author.name', 'authorName')
    .where('event.caseId = :id', { id }).orderBy('event.id', 'DESC').limit(historyPageSize + 1);
  if (before) query.andWhere('event.id < :before', { before });
  const canAssign = !before && record.retentionState === 'active' && canAssignCase(user);
  const [entries, assignments, roster, requests, recovery] = await Promise.all([
    query.getRawMany(), before ? null : caseAssignmentIds(source.manager, [record]),
    canAssign ? supportAgentAccounts(source).where('agent.active = TRUE').getRawMany() : [],
    !before && user.role === 'superadmin' ? latestRemovalRequests(source, [record]) : null,
    !before && record.retentionState === 'active' ? getCaseRecoveryReferral(id) : null,
  ]);
  const events = entries.slice(0, historyPageSize);
  const history = { events, nextBefore: entries.length > historyPageSize ? events.at(-1).id : null };
  if (before) return history;
  const ids = [...assignments.get(id)];
  const names = await caseAssigneeNames(source.manager, [...new Set([...ids, record.createdBy])]);
  const assignees = ids.map((agentId) => describeAssignee(agentId, names));
  const { agentBinDismissals: _dismissals, ...details } = record;
  const assignmentOptions = canAssign ? roster.filter(rosterAccountAvailable).map(({ userId, name }) => ({ id: Number(userId), name })) : null;
  if (assignmentOptions && !assignmentOptions.some(({ id: agentId }) => agentId === record.createdBy)) {
    assignmentOptions.unshift(describeAssignee(record.createdBy, names));
  }
  return { ...details, agentId: assignees[0].id, assignees, assignmentOptions, recovery, ...(requests && { removalRequest: requests.get(id) ?? null }), ...history };
}

async function lockCase(manager, user, id) {
  const record = await manager.getRepository(SupportCase).findOne({ where: { id }, lock: writeLock });
  if (!record) throw supportError('Support case not found.', 404);
  if (user.role !== 'superadmin') {
    const hidden = record.retentionState === 'final_bin' || (record.retentionState === 'admin_review' &&
      (!record.agentBinDismissals || record.agentBinDismissals.includes(user.id)));
    const canAccess = !hidden && (record.createdBy === user.id || record.agentId === user.id ||
      await manager.getRepository(SupportCaseCollaborator).existsBy({ caseId: id, agentId: user.id }));
    if (!canAccess) {
      throw supportError('Support case not found.', 404);
    }
  }
  return record;
}

function requireActiveCase(record) {
  if (record.retentionState !== 'active') throw supportError('Restore this case before changing it.', 409);
}

export async function referSupportCaseRecovery(user, caseId, reason) {
  await ensureResetSchema();
  const source = await getSupportSource();
  return source.transaction(async (manager) => {
    const record = await lockCase(manager, user, caseId);
    await requireSupportAgent(manager, user, writeLock);
    requireActiveCase(record);
    await sendCaseToRecovery(manager, caseId, user, { reason });
    await manager.getRepository(SupportCase).update({ id: caseId }, {
      reasonCode: 'recovery', version: record.version + 1, updatedAt: new Date(),
    });
    return { id: caseId };
  });
}

async function sendCaseToRecovery(manager, caseId, user, { kind, reason }) {
  const referredKind = await referLearningRecovery(manager, caseId, user.id, reason, kind);
  const subject = referredKind === 'profile' ? 'Profile' : 'Learning history';
  await addCaseEvent(manager, caseId, user, 'activity', `${subject} referred for recovery review.\nReason: ${reason}`);
}

export async function requireAssignableAgent(manager, agentId) {
  const account = await readAccount(manager, agentId, writeLock);
  const agent = await manager.getRepository(SupportAgent).findOne({ where: { userId: agentId }, lock: writeLock });
  if (!agent?.active || !accountAvailable(account)) throw supportError('Choose an active support agent.', 409);
}

function addCaseEvent(manager, caseId, user, kind, body, activityClass = 'worked') {
  return manager.getRepository(SupportCaseEvent).insert({ caseId, authorId: user.id, kind, body,
    createdAt: new Date(), activityClass: user.role === 'superadmin' ? 'administrative' : activityClass });
}

function resolutionFields(record, details, user) {
  if (details.status !== 'resolved') return { resolution: null, resolvedBy: null, resolvedAgentId: null, resolvedOn: null };
  const wasResolved = record?.status === 'resolved';
  return {
    resolution: details.resolution,
    resolvedOn: details.resolvedOn || record?.resolvedOn || supportDay(),
    resolvedBy: wasResolved ? record.resolvedBy : user.id,
    resolvedAgentId: wasResolved ? record.resolvedAgentId : user.role === 'superadmin' ? null : user.id,
  };
}

const statusText = { open: 'open', in_progress: 'in progress', resolved: 'resolved' };
const caseFieldLabels = { title: 'subject', kind: 'case type', reasonCode: 'case reason', customerName: 'customer name', customerEmail: 'customer email',
  customerPhone: 'customer phone', reference: 'Tawk reference', description: 'case summary' };
const agentList = (ids) => ids.map((id) => `#${id}`).join(', ');

export async function saveSupportCase(user, id, details) {
  if (details.recovery || details.reasonCode === 'recovery') await ensureResetSchema();
  const source = await getSupportSource();
  return source.transaction(async (manager) => {
    const record = id ? await lockCase(manager, user, id) : null;
    if (record) await requireSupportAgent(manager, user);
    const { version, confirmedStatus, statusReason, agentIds, recovery, ...fields } = details;
    fields.reasonCode ??= record?.reasonCode ?? 'general';
    if (recovery && (fields.reasonCode !== 'recovery' || fields.status === 'resolved')) {
      throw supportError('Choose Recovery and an open or in-progress case to send this request.');
    }
    if (!recovery && fields.reasonCode === 'recovery' && record?.reasonCode !== 'recovery') {
      const [linked] = record ? await manager.query('SELECT reset_id FROM learning_recovery_referrals WHERE case_id = ? LIMIT 1', [id]) : [];
      if (!linked) throw supportError('Complete the recovery details before saving this case.');
    }
    if (record?.reasonCode === 'recovery' && fields.reasonCode !== 'recovery') {
      throw supportError('Keep Recovery as the reason for a referred case.', 409);
    }
    const statusChanged = record && record.status !== fields.status;
    if (agentIds && (!record || !canAssignCase(user))) {
      throw supportError('An ApexPanel administrator can assign agents to an existing case.', 403);
    }
    if (record) {
      requireActiveCase(record);
      checkVersion(record, version);
      if (statusChanged && confirmedStatus !== fields.status) {
        throw supportError('Confirm the case status change before saving.', 409);
      }
      if (statusChanged && !statusReason) throw supportError('Enter a reason for changing the status.');
    }
    const isAdmin = user.role === 'superadmin';
    const assigneeIds = agentIds && (agentIds.length ? agentIds : [record.createdBy]);
    const previousAssignees = assigneeIds ? [...(await caseAssignmentIds(manager, [record])).get(id)] : [];
    const assignmentChanged = assigneeIds && (previousAssignees[0] !== assigneeIds[0] || previousAssignees.length !== assigneeIds.length ||
      assigneeIds.some((value) => !previousAssignees.includes(value)));
    const added = assignmentChanged ? assigneeIds.filter((value) => !previousAssignees.includes(value) &&
      value !== user.id && value !== record.createdBy) : [];
    // Lock newly assigned accounts and the acting agent in ID order when cases are shared concurrently.
    const affectedAgents = isAdmin ? added : [...added, user.id];
    for (const value of affectedAgents.sort((a, b) => a - b)) {
      if (value === user.id) await requireSupportAgent(manager, user, writeLock);
      else await requireAssignableAgent(manager, value);
    }
    const cases = manager.getRepository(SupportCase);
    const agentId = record?.agentId ?? record?.createdBy ?? user.id;
    const changes = { ...fields, agentId: assignmentChanged ? assigneeIds[0] : agentId,
      ...resolutionFields(record, fields, user), updatedAt: new Date() };
    const recordWork = fields.status === 'resolved' && (!record || statusChanged) ? 'resolved' : 'worked';
    if (!record) {
      const saved = await cases.insert({ ...changes, createdBy: user.id });
      const caseId = saved.identifiers[0].id;
      const event = [`Case created as ${statusText[fields.status]}.`, `Case reason: ${SUPPORT_CASE_REASONS[fields.reasonCode]}.`,
        `Assigned accounts: ${agentList([agentId])}.`];
      if (recovery) event.push(`Case summary: ${fields.description}`);
      if (changes.resolution) event.push(`Resolution: ${changes.resolution}`);
      await addCaseEvent(manager, caseId, user, 'activity', event.join('\n'), recordWork);
      if (recovery) await sendCaseToRecovery(manager, caseId, user, recovery);
      return { id: caseId, referred: Boolean(recovery) };
    }
    const activity = [];
    if (statusChanged) activity.push(`Status changed from ${statusText[record.status]} to ${statusText[fields.status]}.`, `Reason: ${statusReason}`);
    const editedFields = Object.entries(caseFieldLabels).filter(([field]) => record[field] !== changes[field]).map(([, label]) => label);
    if (editedFields.length) activity.push(`Updated ${editedFields.join(', ')}.`);
    if (record.reasonCode !== changes.reasonCode) activity.push(`Case reason: ${SUPPORT_CASE_REASONS[changes.reasonCode]}.`);
    if (changes.reasonCode === 'recovery' && changes.description !== record.description) activity.push(`Case summary: ${changes.description}`);
    if (record.status === 'resolved' && fields.status === 'resolved' && record.resolvedOn !== changes.resolvedOn) {
      activity.push(`Resolution date changed to ${changes.resolvedOn}.`);
    }
    if (changes.resolution && changes.resolution !== record.resolution) activity.push(`Resolution: ${changes.resolution}`);
    const activityClass = activity.length ? recordWork : 'administrative';
    if (assignmentChanged) activity.push(`Assigned accounts changed from ${agentList(previousAssignees)} to ${agentList(assigneeIds)}.`);
    if (!activity.length && !recovery) return { id };
    await cases.update({ id }, { ...changes, version: record.version + 1 });
    if (assignmentChanged) {
      const collaborators = manager.getRepository(SupportCaseCollaborator);
      await collaborators.delete({ caseId: id });
      if (assigneeIds.length > 1) await collaborators.insert(assigneeIds.slice(1).map((agentId) => ({ caseId: id, agentId })));
    }
    if (activity.length) await addCaseEvent(manager, id, user, 'activity', activity.join('\n'), activityClass);
    if (recovery) await sendCaseToRecovery(manager, id, user, recovery);
    return { id, referred: Boolean(recovery) };
  });
}

export async function changeRecoveryCaseStatus(user, resetId, { status, version, reason }) {
  await ensureResetSchema();
  const source = await getSupportSource();
  return source.transaction(async manager => {
    const [linked] = await manager.query(`SELECT c.id FROM learning_recovery_referrals q
      JOIN learning_data_resets r ON r.id = q.reset_id
      JOIN users u ON u.id = IF(r.status = 'restored', COALESCE(r.replacement_user_id, r.user_id), r.user_id)
      JOIN support_cases c ON c.id = q.case_id AND c.customer_email = COALESCE(r.recovery_email, u.email)
      WHERE r.id = ? AND c.retention_state = 'active' AND NULLIF(TRIM(c.reference), '') IS NOT NULL
        AND c.updated_at >= r.requested_at FOR UPDATE`, [resetId]);
    if (!linked) throw supportError('Verify the linked Support case before changing its status.', 409);
    const cases = manager.getRepository(SupportCase);
    const record = await cases.findOneBy({ id: linked.id });
    checkVersion(record, version);
    if (record.status === status) return { id: record.id, status };
    const resolution = resolutionFields(record, { status, resolution: reason }, user);
    await cases.update({ id: record.id }, { ...resolution, resolvedAgentId: null, status, version: version + 1, updatedAt: new Date() });
    await addCaseEvent(manager, record.id, user, 'activity',
      `Recovery changed case status from ${statusText[record.status]} to ${statusText[status]}.\nReason: ${reason}`, 'administrative');
    return { id: record.id, status };
  });
}

export async function addSupportCaseNote(user, id, note) {
  const source = await getSupportSource();
  return source.transaction(async (manager) => {
    const record = await lockCase(manager, user, id);
    await requireSupportAgent(manager, user, writeLock);
    requireActiveCase(record);
    await addCaseEvent(manager, id, user, 'note', note);
    await manager.getRepository(SupportCase).update({ id }, { updatedAt: new Date() });
    return { id };
  });
}

const retentionActions = new Map(Object.entries({
  trash: { from: ['active'], to: 'recycle_bin', activity: 'Moved to the Recycle Bin.' },
  restore: { from: SUPPORT_CASE_BIN_STATES, to: 'active', activity: 'Restored from the Recycle Bin.' },
  request_deletion: { from: ['recycle_bin', 'admin_review'], to: 'admin_review', agentOnly: true, activity: `${agentRemovalActivity} and sent for administrator review.` },
  mark_ready_for_deletion: { from: ['recycle_bin', 'admin_review'], to: 'final_bin', adminOnly: true, activity: 'Marked ready for permanent deletion.' },
  return_for_review: { from: ['final_bin'], to: 'admin_review', adminOnly: true, activity: 'Returned to the administrator review queue.' },
  purge: { from: ['final_bin'], to: null, adminOnly: true },
}));

export async function changeCaseRetention(user, id, { action, version, reason }) {
  const transition = retentionActions.get(action);
  if (!transition) throw supportError('Choose a valid case action.');
  const isAdmin = user.role === 'superadmin';
  if ((transition.adminOnly && !isAdmin) || (transition.agentOnly && isAdmin)) {
    throw supportError('This action is unavailable for your support role.', 403);
  }
  const source = await getSupportSource();
  return source.transaction(async (manager) => {
    const record = await lockCase(manager, user, id);
    await requireSupportAgent(manager, user, writeLock);
    checkVersion(record, version);
    if (!transition.from.includes(record.retentionState)) {
      throw supportError('This action is unavailable in the current Recycle Bin stage.', 409);
    }
    const cases = manager.getRepository(SupportCase);
    if (action === 'purge') {
      await manager.getRepository(SupportCaseEvent).delete({ caseId: id });
      await cases.delete({ id });
    } else {
      const now = new Date();
      await cases.update({ id }, {
        retentionState: transition.to,
        version: version + 1,
        updatedAt: now,
        ...(action === 'trash' && { trashedAt: now, trashReason: reason }),
        ...(action === 'restore' && { trashedAt: null, trashReason: null, agentBinDismissals: null }),
        ...(action === 'request_deletion' && { agentBinDismissals: [...(record.agentBinDismissals ?? []), user.id] }),
      });
      await addCaseEvent(manager, id, user, 'activity', reason ? `${transition.activity}\nReason: ${reason}` : transition.activity, 'administrative');
    }
    return { id, retentionState: transition.to };
  });
}
