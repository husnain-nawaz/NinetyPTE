import { EntitySchema } from 'typeorm';
import { SUPPORT_CASE_RETENTION_STATES, SUPPORT_CASE_STATUSES, SUPPORT_CASE_TYPES, SUPPORT_LIMITS,
  SUPPORT_QUOTA_METRICS, SUPPORT_QUOTA_PERIODS } from '../../shared/supportWorkspace.js';

const accountId = (name, options = {}) => ({ name, type: 'int', unsigned: true, ...options });
const id = { type: 'int', unsigned: true, primary: true, generated: 'increment' };
const version = { type: 'int', unsigned: true, default: 0 };
const createdAt = { name: 'created_at', type: 'datetime', precision: 3, default: () => 'CURRENT_TIMESTAMP(3)' };
const updatedAt = { name: 'updated_at', type: 'datetime', precision: 3, default: () => 'CURRENT_TIMESTAMP(3)', onUpdate: 'CURRENT_TIMESTAMP(3)' };

export const SupportAgent = new EntitySchema({
  name: 'support_agents',
  columns: {
    userId: accountId('user_id', { primary: true }),
    dailyTarget: { name: 'daily_target', type: 'smallint', unsigned: true },
    active: { type: Boolean, default: true },
    version,
    createdAt,
    updatedAt,
  },
});

export const SupportCase = new EntitySchema({
  name: 'support_cases',
  columns: {
    id,
    kind: { type: 'enum', enum: SUPPORT_CASE_TYPES },
    reasonCode: { name: 'reason_code', type: 'varchar', length: 24, default: 'general' },
    status: { type: 'enum', enum: SUPPORT_CASE_STATUSES, default: 'open' },
    title: { type: 'varchar', length: SUPPORT_LIMITS.title },
    customerName: { name: 'customer_name', type: 'varchar', length: SUPPORT_LIMITS.customerName },
    customerEmail: { name: 'customer_email', type: 'varchar', length: SUPPORT_LIMITS.email, nullable: true },
    customerPhone: { name: 'customer_phone', type: 'varchar', length: SUPPORT_LIMITS.phone, nullable: true },
    reference: { type: 'varchar', length: SUPPORT_LIMITS.reference, nullable: true },
    description: { type: 'text' },
    resolution: { type: 'text', nullable: true },
    agentId: accountId('agent_id', { nullable: true }),
    createdBy: accountId('created_by'),
    resolvedBy: accountId('resolved_by', { nullable: true }),
    resolvedAgentId: accountId('resolved_agent_id', { nullable: true }),
    resolvedOn: { name: 'resolved_on', type: 'date', nullable: true },
    retentionState: { name: 'retention_state', type: 'enum', enum: SUPPORT_CASE_RETENTION_STATES, default: 'active' },
    trashedAt: { name: 'trashed_at', type: 'datetime', precision: 3, nullable: true },
    trashReason: { name: 'trash_reason', type: 'varchar', length: SUPPORT_LIMITS.trashReason, nullable: true },
    agentBinDismissals: { name: 'agent_bin_dismissals', type: 'simple-json', nullable: true },
    version,
    createdAt,
    updatedAt,
  },
  indices: [
    { name: 'idx_support_case_agent_status', columns: ['agentId', 'status', 'id'] },
    { name: 'idx_support_case_resolution_day', columns: ['resolvedOn', 'resolvedAgentId'] },
  ],
});

export const SupportCaseEvent = new EntitySchema({
  name: 'support_case_events',
  columns: {
    id,
    caseId: accountId('case_id'),
    authorId: accountId('author_id'),
    kind: { type: 'enum', enum: ['note', 'activity'] },
    body: { type: 'text' },
    activityClass: { name: 'activity_class', type: 'enum', enum: ['worked', 'resolved', 'administrative'], nullable: true },
    createdAt,
  },
  indices: [
    { name: 'idx_support_event_case', columns: ['caseId', 'id'] },
    { name: 'idx_support_event_author_date', columns: ['authorId', 'createdAt'] },
  ],
});

export const SupportCaseCollaborator = new EntitySchema({
  name: 'support_case_collaborators',
  columns: {
    caseId: accountId('case_id', { primary: true }),
    agentId: accountId('agent_id', { primary: true }),
  },
  foreignKeys: [{ target: 'support_cases', columnNames: ['case_id'], referencedColumnNames: ['id'], onDelete: 'CASCADE' }],
  indices: [{ name: 'idx_support_collaborator_agent', columns: ['agentId', 'caseId'] }],
});

export const SupportQuota = new EntitySchema({
  name: 'support_quotas',
  columns: {
    id,
    agentId: accountId('agent_id'),
    metric: { type: 'enum', enum: SUPPORT_QUOTA_METRICS },
    period: { type: 'enum', enum: SUPPORT_QUOTA_PERIODS },
    startsOn: { name: 'starts_on', type: 'date' },
    endsOn: { name: 'ends_on', type: 'date' },
    target: { type: 'smallint', unsigned: true },
    updatedBy: accountId('updated_by'),
    version,
    createdAt,
    updatedAt,
  },
  indices: [{ name: 'uq_support_quota_window', columns: ['agentId', 'metric', 'startsOn', 'endsOn'], unique: true }],
});

export const SupportDailyTotal = new EntitySchema({
  name: 'support_daily_totals',
  columns: {
    agentId: accountId('agent_id', { primary: true }),
    day: { type: 'date', primary: true },
    resolvedTotal: { name: 'resolved_total', type: 'smallint', unsigned: true },
    updatedBy: accountId('updated_by'),
    updatedAt,
  },
  indices: [{ name: 'idx_support_totals_day', columns: ['day', 'agentId'] }],
});
