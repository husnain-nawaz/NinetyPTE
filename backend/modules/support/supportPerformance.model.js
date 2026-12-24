import { SUPPORT_LIMITS, nextSupportDate, supportDay, supportDayBoundary } from '../../shared/supportWorkspace.js';
import { getSupportSource } from './supportAccess.js';
import { SupportAgent, SupportQuota } from './support.entities.js';
import { requireAssignableAgent, requireSupportAgent, supportError } from './support.model.js';

function progress(rows, startsOn, endsOn) {
  const worked = new Set();
  const resolved = new Set();
  for (const row of rows) {
    if (row.day < startsOn || row.day > endsOn) continue;
    worked.add(row.caseId);
    if (Number(row.resolved)) resolved.add(row.caseId);
  }
  return { worked: worked.size, resolved: resolved.size };
}

async function recordedActivity(source, agentId, startsOn, endsOn) {
  const today = supportDay();
  if (startsOn > today) return [];
  const lastDay = endsOn > today ? today : endsOn;
  // Existing history predates activity classes and used these fixed system messages.
  return source.query(`SELECT DATE_FORMAT(DATE_ADD(created_at, INTERVAL 5 HOUR), '%Y-%m-%d') AS day,
    case_id AS caseId, MAX(CASE WHEN activity_class = 'resolved' OR (activity_class IS NULL AND kind = 'activity'
      AND (body LIKE 'Status changed to resolved.%' OR body LIKE 'Case created as resolved.%')) THEN 1 ELSE 0 END) AS resolved
    FROM support_case_events
    WHERE author_id = ? AND created_at >= ? AND created_at < ?
      AND (activity_class IN ('worked', 'resolved') OR (activity_class IS NULL AND (kind = 'note'
        OR body LIKE 'Case created as %' OR body LIKE 'Status changed to %'
        OR body = 'Case details updated.' OR body LIKE 'Resolution:%' OR body LIKE 'Resolution date changed to %')))
    GROUP BY day, case_id ORDER BY day ASC`,
  [agentId, supportDayBoundary(startsOn), supportDayBoundary(nextSupportDate(lastDay))]);
}

export async function readSupportPerformance(user, requestedAgent, from, to) {
  const source = await getSupportSource();
  await requireSupportAgent(source.manager, user);
  const isAdmin = user.role === 'superadmin';
  if (!isAdmin && requestedAgent && requestedAgent !== user.id) throw supportError('Only a Super Admin can view another agent’s performance.', 403);
  const agentId = isAdmin ? requestedAgent : user.id;
  if (!agentId || !await source.getRepository(SupportAgent).existsBy({ userId: agentId })) throw supportError('Choose a support agent.', 404);

  const quotas = await source.getRepository(SupportQuota).createQueryBuilder('quota')
    .where('quota.agentId = :agentId', { agentId })
    .andWhere('quota.startsOn <= :to AND quota.endsOn >= :from', { from, to })
    .orderBy('quota.startsOn', 'DESC').addOrderBy('quota.id', 'DESC').getMany();
  const rangeStart = quotas.reduce((least, quota) => quota.startsOn < least ? quota.startsOn : least, from);
  const rangeEnd = quotas.reduce((greatest, quota) => quota.endsOn > greatest ? quota.endsOn : greatest, to);
  const activity = await recordedActivity(source, agentId, rangeStart, rangeEnd);
  const byDay = new Map();
  for (const entry of activity) {
    if (entry.day < from || entry.day > to) continue;
    const day = byDay.get(entry.day) ?? { day: entry.day, worked: 0, resolved: 0 };
    day.worked += 1;
    day.resolved += Number(entry.resolved);
    byDay.set(entry.day, day);
  }
  return {
    agentId,
    ...progress(activity, from, to),
    days: [...byDay.values()],
    quotas: quotas.map((quota) => ({ ...quota, completed: progress(activity, quota.startsOn, quota.endsOn)[quota.metric] })),
  };
}

export function validateSupportRange(startsOn, endsOn) {
  const span = Date.parse(endsOn) - Date.parse(startsOn);
  if (span < 0 || span >= SUPPORT_LIMITS.quotaDays * 86400000) {
    throw supportError(`Choose a date range of up to ${SUPPORT_LIMITS.quotaDays} days.`);
  }
}

export async function saveSupportQuota(user, agentId, quotaId, details) {
  const source = await getSupportSource();
  const { version, ...fields } = details;
  try {
    return await source.transaction(async (manager) => {
      const quotas = manager.getRepository(SupportQuota);
      if (!quotaId) {
        await requireAssignableAgent(manager, agentId);
        const saved = await quotas.insert({ ...fields, agentId, updatedBy: user.id });
        return { id: saved.identifiers[0].id, agentId };
      }
      const quota = await quotas.findOne({ where: { id: quotaId, agentId }, lock: { mode: 'pessimistic_write' } });
      if (!quota) throw supportError('Support quota not found.', 404);
      if (quota.version !== version) throw supportError('This quota changed. Reload it and try again.', 409);
      await quotas.update({ id: quotaId }, { ...fields, updatedBy: user.id, version: version + 1 });
      return { id: quotaId, agentId };
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw supportError('A quota already exists for this agent, metric, and date range.', 409);
    throw err;
  }
}
