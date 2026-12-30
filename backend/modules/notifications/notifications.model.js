import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';

/**
 * Ensures the notifications and student support ticket tables exist.
 */
export async function ensureNotificationTables() {
  await ensureTables('notify', ['user_notifications', 'support_tickets']);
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
