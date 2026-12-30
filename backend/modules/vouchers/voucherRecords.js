import { In } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { accountNumberFor } from '../../shared/accountNumber.js';
import { findActiveAccountIdByNumber } from '../auth/accountNumbers.model.js';
import { User } from '../auth/user.entity.js';

const accountColumns = { id: true, name: true, email: true, phone: true, phoneCode: true, accountNumberKey: true };

function voucherAccount(row) {
  const { id, name, email, phone, phoneCode, deletedAt } = row;
  return { id, name, email, phone: phone ? [phoneCode, phone].filter(Boolean).join(' ') : null,
    accountNumber: accountNumberFor(row), deleted: Boolean(deletedAt) };
}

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
    select: { ...accountColumns, deletedAt: true },
  });
  return new Map(rows.map((row) => [row.id, voucherAccount(row)]));
}

const phoneDigits = "REGEXP_REPLACE(COALESCE(student.phone, ''), '[^0-9]', '')";
const countryDigits = "REGEXP_REPLACE(COALESCE(student.phoneCode, ''), '[^0-9]', '')";
const internationalPhone = `CONCAT(${countryDigits}, TRIM(LEADING '0' FROM ${phoneDigits}))`;

export async function searchVoucherStudents(value) {
  const search = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 190) : '';
  if (search.length < 2) return [];
  const accountId = await findActiveAccountIdByNumber(search);
  const source = await getDataSource('auth');
  const query = source.getRepository(User).createQueryBuilder('student')
    .select(Object.keys(accountColumns).map((key) => `student.${key}`))
    .where("student.deletedAt IS NULL AND student.role = 'student'");

  if (search.startsWith('#')) {
    if (!accountId) return [];
    query.andWhere('student.id = :accountId', { accountId });
  } else {
    const escaped = search.replace(/[!%_]/g, '!$&');
    const matches = ["LOWER(student.name) LIKE :contains ESCAPE '!'", "LOWER(student.email) LIKE :contains ESCAPE '!'"];
    const parameters = { search, contains: `%${escaped}%`, prefix: `${escaped}%`, accountId };
    const digits = /^[\d+\s().-]+$/.test(search) ? search.replace(/\D/g, '').replace(/^00(?=\d{7,}$)|^0(?=\d{7,}$)/, '') : '';
    if (accountId) matches.unshift('student.id = :accountId');
    if (digits.length >= 4) {
      matches.push(`${phoneDigits} LIKE :phone`, `${internationalPhone} LIKE :phone`);
      parameters.phone = `%${digits}%`;
    }
    query.andWhere(`(${matches.join(' OR ')})`, parameters)
      .orderBy(`CASE WHEN student.id = :accountId THEN 0 WHEN LOWER(student.email) = :search THEN 1
        WHEN LOWER(student.name) LIKE :prefix ESCAPE '!' THEN 2 ELSE 3 END`, 'ASC');
  }

  const rows = await query.addOrderBy('student.name', 'ASC').addOrderBy('student.id', 'ASC').limit(8).getMany();
  return rows.map((row) => {
    const { id, name, email, phone, accountNumber } = voucherAccount(row);
    return { id, name, email, phone, accountNumber };
  });
}

export async function voucherPage(builder, { page, pageSize }) {
  const size = Math.min(50, Math.max(1, Math.trunc(Number(pageSize)) || 20));
  const total = await builder.getCount();
  const totalPages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(totalPages, Math.max(1, Math.trunc(Number(page)) || 1));
  const items = total ? await builder.offset((current - 1) * size).limit(size).getRawMany() : [];
  return { items, total, totalPages, page: current, pageSize: size };
}
