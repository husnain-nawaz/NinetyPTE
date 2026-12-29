import { In, IsNull } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { accountKeyFromNumber, accountNumberFor } from '../../shared/accountNumber.js';
import { User } from './user.entity.js';

const users = async () => (await getDataSource('auth')).getRepository(User);

export async function loadAccountNumbers(userIds) {
  const ids = [...new Set(userIds.map(Number).filter(id => Number.isInteger(id) && id > 0 && id <= 0xffff_ffff))];
  if (!ids.length) return new Map();
  const rows = await readWithSchemaRecovery(async () => (await users()).find({
    select: { id: true, accountNumberKey: true }, where: { id: In(ids) },
  }), () => ensureTables('auth', ['users']));
  return new Map(rows.map(row => [row.id, accountNumberFor(row)]));
}

export async function findAccountIdsByNumber(number, { activeOnly = false } = {}) {
  const key = accountKeyFromNumber(number);
  if (!key) return [];
  const filter = activeOnly ? { deletedAt: IsNull() } : {};
  const rows = await readWithSchemaRecovery(async () => (await users()).find({
    select: { id: true }, where: [
      { ...filter, accountNumberKey: key },
      { ...filter, id: key, accountNumberKey: IsNull() },
    ], order: { id: 'DESC' },
  }), () => ensureTables('auth', ['users']));
  return rows.map(({ id }) => id);
}

export async function findActiveAccountIdByNumber(number) {
  const [id, duplicate] = await findAccountIdsByNumber(number, { activeOnly: true });
  return duplicate ? null : id ?? null;
}

export async function loadActiveAccountNumbers(numbers) {
  const keys = [...new Set(numbers.map(accountKeyFromNumber).filter(Boolean))];
  if (!keys.length) return new Set();
  const rows = await (await users()).find({
    select: { id: true, accountNumberKey: true }, where: [
      { deletedAt: IsNull(), accountNumberKey: In(keys) },
      { deletedAt: IsNull(), accountNumberKey: IsNull(), id: In(keys) },
    ],
  });
  return new Set(rows.map(accountNumberFor));
}
