import { In } from 'typeorm';
import { isPortalRestricted } from '../../shared/accountAccess.js';
import { SUPPORT_TIME_ZONE, supportDay } from '../../shared/supportWorkspace.js';
import { User } from '../auth/user.entity.js';
import { getSupportSource } from './supportAccess.js';
import { SupportAgent, SupportCase, SupportCaseEvent, SupportDailyTotal } from './support.entities.js';

const writeLock = { mode: 'pessimistic_write' };
const accountColumns = {
  id: true, name: true, email: true, role: true, deletedAt: true, dashboardRestricted: true, dashboardRestrictedUntil: true,
};
const pageSize = 25;
const agentVisibleStates = ['active', 'recycle_bin'];
const caseDateColumns = { updated: 'updatedAt', created: 'createdAt', resolved: 'resolvedOn', trashed: 'trashedAt' };
const localOffset = new Intl.DateTimeFormat('en-US', { timeZone: SUPPORT_TIME_ZONE, timeZoneName: 'longOffset' });

function dayBoundary(day, nextDay = false) {
  const date = new Date(`${day}T00:00:00Z`);
  if (nextDay) date.setUTCDate(date.getUTCDate() + 1);
  const zone = localOffset.formatToParts(date).find(({ type }) => type === 'timeZoneName').value;
  return new Date(`${date.toISOString().slice(0, 10)}T00:00:00${zone.slice(3) || 'Z'}`);
}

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

async function requireSupportAgent(manager, user, lock) {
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
  const agentsQuery = source.getRepository(SupportAgent).createQueryBuilder('agent')
    .leftJoin(User, 'account', 'account.id = agent.userId')
    .select('account.name', 'name').addSelect('account.email', 'email')
    .addSelect('account.role', 'role').addSelect('account.deletedAt', 'deletedAt')
    .addSelect('account.dashboardRestricted', 'dashboardRestricted').addSelect('account.dashboardRestrictedUntil', 'dashboardRestrictedUntil')
    .addSelect('agent.userId', 'userId').addSelect('agent.dailyTarget', 'dailyTarget')
    .addSelect('agent.active', 'active').addSelect('agent.version', 'version')
    .orderBy('agent.active', 'DESC').addOrderBy('account.name', 'ASC').addOrderBy('agent.userId', 'ASC');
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
      available: active && accountAvailable({ ...row, dashboardRestricted: Boolean(Number(row.dashboardRestricted)) }),
      dailyTarget: Number(row.dailyTarget), version: Number(row.version), recordedTotal, manualTotal,
      resolvedTotal: manualTotal ?? recordedTotal,
    };
  });
}

function caseQuery(source, user) {
  const query = source.getRepository(SupportCase).createQueryBuilder('supportCase')
    .leftJoin(User, 'agent', 'agent.id = supportCase.agentId')
    .addSelect('agent.name', 'agentName');
  if (user.role !== 'superadmin') {
    query.where('supportCase.agentId = :actorId', { actorId: user.id })
      .andWhere('supportCase.retentionState IN (:...visibleStates)', { visibleStates: agentVisibleStates });
  }
  return query;
}

export async function listSupportCases(user, { page, view, binState, status, kind, agent, search, dateField, from, to, sort }) {
  const source = await getSupportSource();
  await requireSupportAgent(source.manager, user);
  const query = caseQuery(source, user);
  const isAdmin = user.role === 'superadmin';
  if (!isAdmin && view === 'final_bin') throw supportError('Super Admin access is required.', 403);
  const states = view === 'recycle_bin' && isAdmin ? ['recycle_bin', 'admin_review'] : [view];
  query.andWhere('supportCase.retentionState IN (:...states)', { states });
  if (isAdmin && view === 'recycle_bin' && binState) query.andWhere('supportCase.retentionState = :binState', { binState });
  if (status) query.andWhere('supportCase.status = :status', { status });
  if (kind) query.andWhere('supportCase.kind = :kind', { kind });
  if (isAdmin && agent === 'unassigned') query.andWhere('supportCase.agentId IS NULL');
  else if (isAdmin && agent) query.andWhere('supportCase.agentId = :agent', { agent });
  if (search) query.andWhere(`LOCATE(:search, CONCAT_WS(' ', supportCase.id, supportCase.title, supportCase.customerName,
    supportCase.customerEmail, supportCase.customerPhone, supportCase.reference)) > 0`, { search });
  const dateColumn = `supportCase.${caseDateColumns[dateField]}`;
  const isDateOnly = dateField === 'resolved';
  if (from) query.andWhere(`${dateColumn} >= :from`, { from: isDateOnly ? from : dayBoundary(from) });
  if (to) query.andWhere(`${dateColumn} ${isDateOnly ? '<=' : '<'} :to`, { to: isDateOnly ? to : dayBoundary(to, true) });
  const direction = sort === 'oldest' ? 'ASC' : 'DESC';
  const rows = await query.select([
    'supportCase.id AS id', 'supportCase.kind AS kind', 'supportCase.status AS status', 'supportCase.title AS title',
    'supportCase.customerName AS customerName', 'supportCase.agentId AS agentId', 'supportCase.updatedAt AS updatedAt',
    'supportCase.retentionState AS retentionState', 'supportCase.createdAt AS createdAt',
    'supportCase.resolvedOn AS resolvedOn', 'supportCase.trashedAt AS trashedAt', 'agent.name AS agentName',
  ]).orderBy(dateColumn, direction).addOrderBy('supportCase.id', direction)
    .offset((page - 1) * pageSize).limit(pageSize + 1).getRawMany();
  return { items: rows.slice(0, pageSize), page, hasMore: rows.length > pageSize };
}

export async function readSupportCase(user, id, before) {
  const source = await getSupportSource();
  await requireSupportAgent(source.manager, user);
  const { entities: [record], raw: [data] } = await caseQuery(source, user).andWhere('supportCase.id = :id', { id }).getRawAndEntities();
  if (!record) throw supportError('Support case not found.', 404);
  const query = source.getRepository(SupportCaseEvent).createQueryBuilder('event')
    .leftJoin(User, 'author', 'author.id = event.authorId')
    .select('event.id', 'id').addSelect('event.kind', 'kind').addSelect('event.body', 'body')
    .addSelect('event.createdAt', 'createdAt').addSelect('author.name', 'authorName')
    .where('event.caseId = :id', { id }).orderBy('event.id', 'DESC').limit(pageSize + 1);
  if (before) query.andWhere('event.id < :before', { before });
  const entries = await query.getRawMany();
  const events = entries.slice(0, pageSize);
  return { ...record, agentName: data.agentName || null, events, nextBefore: entries.length > pageSize ? events.at(-1).id : null };
}

async function lockCase(manager, user, id) {
  const record = await manager.getRepository(SupportCase).findOne({
    where: { id, ...(user.role !== 'superadmin' && { agentId: user.id, retentionState: In(agentVisibleStates) }) }, lock: writeLock,
  });
  if (!record) throw supportError('Support case not found.', 404);
  return record;
}

function requireActiveCase(record) {
  if (record.retentionState !== 'active') throw supportError('Restore this case before changing it.', 409);
}

async function requireAssignableAgent(manager, agentId) {
  if (agentId === null) return;
  const account = await readAccount(manager, agentId, writeLock);
  const agent = await manager.getRepository(SupportAgent).findOne({ where: { userId: agentId }, lock: writeLock });
  if (!agent?.active || !accountAvailable(account)) throw supportError('Choose an active support agent.', 409);
}

function addCaseEvent(manager, caseId, userId, kind, body) {
  return manager.getRepository(SupportCaseEvent).insert({ caseId, authorId: userId, kind, body });
}

function resolutionFields(record, details, user, agentId) {
  if (details.status !== 'resolved') return { resolution: null, resolvedBy: null, resolvedAgentId: null, resolvedOn: null };
  const wasResolved = record?.status === 'resolved';
  return {
    resolution: details.resolution,
    resolvedOn: details.resolvedOn || record?.resolvedOn || supportDay(),
    resolvedBy: wasResolved ? record.resolvedBy : user.id,
    resolvedAgentId: wasResolved ? record.resolvedAgentId : agentId,
  };
}

const statusText = { open: 'open', in_progress: 'in progress', resolved: 'resolved' };

export async function saveSupportCase(user, id, details) {
  const source = await getSupportSource();
  return source.transaction(async (manager) => {
    const record = id ? await lockCase(manager, user, id) : null;
    await requireSupportAgent(manager, user, writeLock);
    if (record) {
      requireActiveCase(record);
      checkVersion(record, details.version);
      if (record.status !== details.status && details.confirmedStatus !== details.status) {
        throw supportError('Confirm the case status change before saving.', 409);
      }
    }
    const agentId = user.role === 'superadmin' ? details.agentId : user.id;
    if (user.role === 'superadmin' && (!record || record.agentId !== agentId)) await requireAssignableAgent(manager, agentId);
    const { version: _version, confirmedStatus: _confirmedStatus, ...fields } = details;
    const cases = manager.getRepository(SupportCase);
    const changes = { ...fields, agentId, ...resolutionFields(record, details, user, agentId), updatedAt: new Date() };
    if (!record) {
      const saved = await cases.insert({ ...changes, createdBy: user.id });
      const caseId = saved.identifiers[0].id;
      const event = `Case created as ${statusText[details.status]}.`;
      await addCaseEvent(manager, caseId, user.id, 'activity', changes.resolution ? `${event}\nResolution: ${changes.resolution}` : event);
      return { id: caseId };
    }
    await cases.update({ id }, { ...changes, version: record.version + 1 });
    const activity = [];
    if (record.status !== details.status) activity.push(`Status changed to ${statusText[details.status]}.`);
    if (record.agentId !== agentId) activity.push(agentId ? `Assigned to account #${agentId}.` : 'Assignment removed.');
    if (record.status === 'resolved' && details.status === 'resolved' && record.resolvedOn !== changes.resolvedOn) {
      activity.push(`Resolution date changed to ${changes.resolvedOn}.`);
    }
    if (changes.resolution && changes.resolution !== record.resolution) activity.push(`Resolution: ${changes.resolution}`);
    await addCaseEvent(manager, id, user.id, 'activity', activity.join('\n') || 'Case details updated.');
    return { id };
  });
}

export async function addSupportCaseNote(user, id, note) {
  const source = await getSupportSource();
  return source.transaction(async (manager) => {
    const record = await lockCase(manager, user, id);
    await requireSupportAgent(manager, user, writeLock);
    requireActiveCase(record);
    await addCaseEvent(manager, id, user.id, 'note', note);
    await manager.getRepository(SupportCase).update({ id }, { updatedAt: new Date() });
    return { id };
  });
}

const retentionActions = new Map(Object.entries({
  trash: { from: ['active'], to: 'recycle_bin', activity: 'Moved to the Recycle Bin.' },
  restore: { from: ['recycle_bin', 'admin_review'], to: 'active', activity: 'Restored from the Recycle Bin.' },
  request_deletion: { from: ['recycle_bin'], to: 'admin_review', agentOnly: true, activity: 'Removed from the agent’s Recycle Bin and sent for Super Admin review.' },
  move_to_final_bin: { from: ['recycle_bin', 'admin_review'], to: 'final_bin', adminOnly: true, activity: 'Moved to the Final Recycle Bin.' },
  return_to_bin: { from: ['final_bin'], to: 'admin_review', adminOnly: true, activity: 'Returned to the Super Admin review queue.' },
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
        ...(action === 'restore' && { trashedAt: null, trashReason: null }),
      });
      await addCaseEvent(manager, id, user.id, 'activity', reason ? `${transition.activity}\nReason: ${reason}` : transition.activity);
    }
    return { id, retentionState: transition.to };
  });
}
