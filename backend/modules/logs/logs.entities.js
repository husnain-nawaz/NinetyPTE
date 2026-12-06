import { EntitySchema } from 'typeorm';

export const AdminAuditLogs = new EntitySchema({
  name: 'admin_audit_logs',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    admin_user_id: { type: 'int', unsigned: true, nullable: true },
    action: { type: 'varchar', length: 120 },
    target_type: { type: 'varchar', length: 80 },
    target_key: { type: 'varchar', length: 120, nullable: true },
    details_json: { type: 'longtext', nullable: true },
    ip_address: { type: 'varchar', length: 64, nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});

export const AuthSecurityLogs = new EntitySchema({
  name: 'auth_security_logs',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    email: { type: 'varchar', length: 190, nullable: true },
    event_type: { type: 'varchar', length: 80 },
    ip_address: { type: 'varchar', length: 64, nullable: true },
    user_agent: { type: 'varchar', length: 255, nullable: true },
    details_json: { type: 'longtext', nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});

export const ApiWebhookLogs = new EntitySchema({
  name: 'api_webhook_logs',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    source: { type: 'varchar', length: 80 },
    endpoint: { type: 'varchar', length: 180 },
    status_code: { type: 'smallint', unsigned: true, default: 200 },
    payload_json: { type: 'longtext', nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});
