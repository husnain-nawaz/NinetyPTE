import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';

/**
 * Ensures audit, security, and webhook logging tables exist in `u340392193_npte_logs`.
 */
export async function ensureLogTables() {
  await ensureTables('logs', ['admin_audit_logs', 'auth_security_logs', 'api_webhook_logs']);
}

export async function writeAuthSecurityLog({ email = null, eventType, ipAddress = null, userAgent = null, details = {} }) {
  const source = await getDataSource('logs');
  await source.createQueryBuilder().insert().into('auth_security_logs')
    .values(scalarFields({
      email,
      event_type: eventType,
      ip_address: ipAddress,
      user_agent: String(userAgent || '').slice(0, 255) || null,
      details_json: serializeJsonParam(details, {}),
    }))
    .updateEntity(false).execute();
}

export async function writeAdminAuditLog({ adminUserId = null, action, targetType, targetKey = null, details = {}, ipAddress = null }) {
  const source = await getDataSource('logs');
  await source.createQueryBuilder().insert().into('admin_audit_logs')
    .values(scalarFields({
      admin_user_id: adminUserId,
      action,
      target_type: targetType,
      target_key: targetKey,
      details_json: serializeJsonParam(details, {}),
      ip_address: ipAddress,
    }))
    .updateEntity(false).execute();
}

const LOG_TABLE_MAP = new Map([
  ['admin', 'admin_audit_logs'],
  ['security', 'auth_security_logs'],
  ['webhooks', 'api_webhook_logs'],
]);

export async function listRecentLogs(logType = 'security') {
  const tableName = LOG_TABLE_MAP.get(logType) || 'auth_security_logs';
  const source = await getDataSource('logs');
  const rows = await source.createQueryBuilder().select('log.*').from(tableName, 'log')
    .orderBy('log.id', 'DESC').limit(100).getRawMany();
  return rows.map((row) => ({
    ...row,
    details: row.details_json ? parseJsonColumn(row.details_json, null) : undefined,
    payload: row.payload_json ? parseJsonColumn(row.payload_json, null) : undefined,
  }));
}
