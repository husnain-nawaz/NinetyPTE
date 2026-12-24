import { isPortalRestricted } from '../../shared/accountAccess.js';
import { supportDay } from '../../shared/supportWorkspace.js';
import { User } from '../auth/user.entity.js';
import { getSupportSource } from './supportAccess.js';
import { SupportAgent, SupportCase, SupportCaseEvent, SupportDailyTotal } from './support.entities.js';

const writeLock = { mode: 'pessimistic_write' };
const accountColumns = {
  id: true, name: true, email: true, role: true, deletedAt: true, dashboardRestricted: true, dashboardRestrictedUntil: true,
};
const pageSize = 25;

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

export async function addSupportAgent(userId, dailyTarget) {
  const source = await getSupportSource();
  return source.transaction(async (manager) => {
    const account = await readAccount(manager, userId, writeLock);
    if (!accountAvailable(account)) throw supportError('Eligible NinetyPTE account not found.', 404);
    const agents = manager.getRepository(SupportAgent);
    if (await agents.existsBy({ userId })) throw supportError('This account is already on the support team.', 409);
    await agents.insert({ userId, dailyTarget });
    return { userId };
  });
}

export async function updateSupportAgent(userId, { dailyTarget, active, version }) {
  const source = await getSupportSource();
  return source.transaction(async (manager) => {
    const account = await readAccount(manager, userId, writeLock);
    const agents = manager.getRepository(SupportAgent);
    const agent = await agents.findOne({ where: { userId }, lock: writeLock });
    if (!agent) throw supportError('Support agent not found.', 404);
    checkVersion(agent, version);
    if (active && !accountAvailable(account)) throw supportError('This account cannot be activated for support.', 409);
    await agents.update({ userId }, { dailyTarget, active, version: version + 1 });
    return { userId, active, dailyTarget };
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
  if (user.role !== 'superadmin') query.where('supportCase.agentId = :actorId', { actorId: user.id });
  return query;
}

export async function listSupportCases(user, { page, status, kind, agent, search }) {
  const source = await getSupportSource();
  await requireSupportAgent(source.manager, user);
  const query = caseQuery(source, user);
  if (status) query.andWhere('supportCase.status = :status', { status });
  if (kind) query.andWhere('supportCase.kind = :kind', { kind });
  if (user.role === 'superadmin' && agent === 'unassigned') query.andWhere('supportCase.agentId IS NULL');
  else if (user.role === 'superadmin' && agent) query.andWhere('supportCase.agentId = :agent', { agent });
  if (search) query.andWhere(`LOCATE(:search, CONCAT_WS(' ', supportCase.id, supportCase.title, supportCase.customerName,
    supportCase.customerEmail, supportCase.customerPhone, supportCase.reference)) > 0`, { search });
  const rows = await query.select([
    'supportCase.id AS id', 'supportCase.kind AS kind', 'supportCase.status AS status', 'supportCase.title AS title',
    'supportCase.customerName AS customerName', 'supportCase.agentId AS agentId', 'supportCase.updatedAt AS updatedAt',
    'agent.name AS agentName',
  ]).orderBy('supportCase.updatedAt', 'DESC').addOrderBy('supportCase.id', 'DESC')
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
    where: { id, ...(user.role !== 'superadmin' && { agentId: user.id }) }, lock: writeLock,
  });
  if (!record) throw supportError('Support case not found.', 404);
  return record;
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
    if (record) checkVersion(record, details.version);
    const agentId = user.role === 'superadmin' ? details.agentId : user.id;
    if (user.role === 'superadmin' && (!record || record.agentId !== agentId)) await requireAssignableAgent(manager, agentId);
    const { version: _version, ...fields } = details;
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
    await lockCase(manager, user, id);
    await requireSupportAgent(manager, user, writeLock);
    await addCaseEvent(manager, id, user.id, 'note', note);
    await manager.getRepository(SupportCase).update({ id }, { updatedAt: new Date() });
    return { id };
  });
}
