import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';

/**
 * Ensures notifications, contact messages, and support tickets tables exist in `u340392193_npte_notify`.
 */
export async function ensureNotificationTables() {
  await ensureTables('notify', ['user_notifications', 'contact_messages', 'support_tickets']);
}

export async function listUserNotifications(userId) {
  const source = await getDataSource('notify');
  const rows = await source.getRepository('user_notifications').createQueryBuilder()
    .select([
      'id', 'user_id AS userId', 'title',
      'body', 'category', 'is_read AS isRead',
      'created_at AS createdAt',
    ])
    .where('user_id = :userId OR user_id IS NULL', scalarFields({ userId }))
    .orderBy('id', 'DESC')
    .limit(50)
    .getRawMany();
  return rows.map((row) => ({ ...row, isRead: Boolean(row.isRead) }));
}

export async function markNotificationRead(userId, notificationId) {
  const source = await getDataSource('notify');
  await source.getRepository('user_notifications').update(scalarFields({ id: notificationId, user_id: userId }), { is_read: 1 });
  return { updated: true };
}

export async function createContactMessage(payload) {
  const source = await getDataSource('notify');
  const res = await source.createQueryBuilder().insert().into('contact_messages')
    .values(scalarFields({
      name: payload.name,
      email: payload.email,
      subject: payload.subject || 'Website Inquiry',
      message: payload.message,
    }))
    .updateEntity(false).execute();
  return { messageId: res.raw.insertId };
}

export async function createSupportTicket(userId, payload) {
  const source = await getDataSource('notify');
  const res = await source.createQueryBuilder().insert().into('support_tickets')
    .values(scalarFields({
      user_id: userId,
      category: payload.category || 'General',
      subject: payload.subject || 'Support Request',
      description: payload.description,
    }))
    .updateEntity(false).execute();
  return { ticketId: res.raw.insertId };
}
