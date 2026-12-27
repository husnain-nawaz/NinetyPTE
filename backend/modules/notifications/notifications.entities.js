import { EntitySchema } from 'typeorm';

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
    name: { type: 'varchar', length: 120 },
    email: { type: 'varchar', length: 190 },
    subject: { type: 'varchar', length: 200 },
    message: { type: 'text' },
    status: { type: 'enum', enum: ['new', 'replied'], default: 'new' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});

export const SupportTickets = new EntitySchema({
  name: 'support_tickets',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    category: { type: 'varchar', length: 80 },
    subject: { type: 'varchar', length: 200 },
    description: { type: 'text' },
    learning_reset_id: { type: 'bigint', unsigned: true, nullable: true },
    status: { type: 'enum', enum: ['open', 'in_progress', 'resolved'], default: 'open' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [{ name: 'uq_ticket_learning_reset', columns: ['learning_reset_id'], unique: true }],
});
