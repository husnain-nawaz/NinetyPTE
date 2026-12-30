import { EntitySchema } from 'typeorm';
import { CONTACT_LIMITS, CONTACT_STATUSES } from '../../shared/contactMessages.js';

export const UserNotifications = new EntitySchema({
  name: 'user_notifications',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true, nullable: true },
    title: { type: 'varchar', length: 180 },
    body: { type: 'text' },
    category: { type: 'enum', enum: ['system', 'subscription', 'score', 'promo'], default: 'system' },
    is_read: { type: 'tinyint', width: 1, default: 0 },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'idx_notify_user', columns: ['user_id', 'is_read'] },
  ],
});

export const ContactMessages = new EntitySchema({
  name: 'contact_messages',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    name: { type: 'varchar', length: CONTACT_LIMITS.name },
    email: { type: 'varchar', length: CONTACT_LIMITS.email },
    phone: { type: 'varchar', length: CONTACT_LIMITS.phone, nullable: true },
    category: { type: 'varchar', length: 80, nullable: true },
    subject: { type: 'varchar', length: CONTACT_LIMITS.subject },
    message: { type: 'text' },
    status: { type: 'enum', enum: Object.keys(CONTACT_STATUSES), default: 'new' },
    staff_note: { type: 'text', nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    trashed_at: { type: 'datetime', nullable: true },
    revision: { type: 'int', unsigned: true, default: 1 },
    submission_key: { type: 'char', length: 36, nullable: true },
  },
  indices: [
    { name: 'idx_contact_bin', columns: ['trashed_at', 'id'] },
    { name: 'uq_contact_submission', columns: ['submission_key'], unique: true },
  ],
});

export const ContactMessageEvents = new EntitySchema({
  name: 'contact_message_events',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    message_id: { type: 'int', unsigned: true },
    actor_name: { type: 'varchar', length: 120 },
    action: { type: 'varchar', length: 24 },
    from_status: { type: 'varchar', length: 16, nullable: true },
    to_status: { type: 'varchar', length: 16, nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [{ name: 'idx_contact_event_message', columns: ['message_id', 'id'] }],
  foreignKeys: [{
    name: 'fk_contact_event_message', target: 'contact_messages', columnNames: ['message_id'],
    referencedColumnNames: ['id'], onDelete: 'CASCADE',
  }],
});

export const SupportTickets = new EntitySchema({
  name: 'support_tickets',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    category: { type: 'varchar', length: 80 },
    subject: { type: 'varchar', length: 200 },
    description: { type: 'text' },
    status: { type: 'enum', enum: ['open', 'in_progress', 'resolved'], default: 'open' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});
