import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';

let ready;

export function ensureVoucherNotifications() {
  ready ??= ensureTables('billing', ['voucher_notifications']).catch((error) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

export function notifyVoucherOwner(manager, userId, voucherType, title, message) {
  return manager.getRepository('voucher_notifications').insert({ user_id: userId, voucher_type: voucherType, title, message });
}

async function inbox() {
  await ensureVoucherNotifications();
  return (await getDataSource('billing')).getRepository('voucher_notifications');
}

export async function listVoucherNotifications(userId) {
  const rows = await (await inbox()).find({ where: { user_id: userId, dismissed: false }, order: { id: 'DESC' }, take: 50 });
  return rows.map(({ id, title, message, is_read, created_at, voucher_type }) => ({
    id, title, message, unread: !is_read, createdAt: created_at, href: `/v1/profile/vouchers?type=${voucher_type}`,
  }));
}

export async function updateVoucherNotifications(userId, action, id) {
  await (await inbox()).update({ user_id: userId, dismissed: false, ...(id !== undefined && { id }) },
    action === 'dismiss' ? { dismissed: true } : { is_read: true });
}
