import { In } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { accountNumberFor } from '../../shared/accountNumber.js';
import { User } from '../auth/user.entity.js';

export function voucherError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

export function voucherText(value, maxLength, label) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || value.length > maxLength || /[\p{Cc}&&[^\n\r\t]]/v.test(value)) {
    throw voucherError(`Enter ${label} of up to ${maxLength} characters.`);
  }
  return value.trim() || null;
}

export async function voucherAccounts(ids) {
  const unique = [...new Set(ids.filter(Boolean).map(Number))];
  if (!unique.length) return new Map();
  const source = await getDataSource('auth');
  const rows = await source.getRepository(User).find({
    where: { id: In(unique) },
    select: { id: true, name: true, email: true, phone: true, phoneCode: true, accountNumberKey: true, deletedAt: true },
  });
  return new Map(rows.map(({ id, name, email, phone, phoneCode, accountNumberKey, deletedAt }) => [id, {
    id, name, email, phone: phone ? [phoneCode, phone].filter(Boolean).join(' ') : null,
    accountNumber: accountNumberFor({ id, accountNumberKey }), deleted: Boolean(deletedAt),
  }]));
}

export async function voucherPage(builder, { page, pageSize }) {
  const size = Math.min(50, Math.max(1, Math.trunc(Number(pageSize)) || 20));
  const total = await builder.getCount();
  const totalPages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(totalPages, Math.max(1, Math.trunc(Number(page)) || 1));
  const items = total ? await builder.offset((current - 1) * size).limit(size).getRawMany() : [];
  return { items, total, totalPages, page: current, pageSize: size };
}
