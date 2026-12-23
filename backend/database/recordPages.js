import { IsNull, Not } from 'typeorm';
import { getDataSource } from '../config/database.js';
import { ensureTables } from './schema.js';

export async function readRecordPage(dbKey, table, select, { page, pageSize, trashed }) {
  const safePageSize = Math.min(Math.max(Math.trunc(Number(pageSize)) || 20, 1), 50);
  const requestedPage = Math.max(Math.trunc(Number(page)) || 1, 1);
  const source = await getDataSource(dbKey);
  const repository = source.getRepository(table);
  const where = { trashed_at: trashed === 'true' ? Not(IsNull()) : IsNull() };
  const total = await repository.countBy(where).catch(async (error) => {
    if (!['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(error.driverError?.code || error.code)) throw error;
    await ensureTables(dbKey, [table]);
    return repository.countBy(where);
  });
  if (total === 0) return { items: [], total, totalPages: 1, page: 1, pageSize: safePageSize };
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const currentPage = Math.min(requestedPage, totalPages);
  const items = await repository.find({
    select: Object.fromEntries([...select, 'trashed_at'].map((field) => [field, true])),
    where,
    order: { id: 'DESC' },
    skip: (currentPage - 1) * safePageSize,
    take: safePageSize,
  });
  return { items, total, totalPages, page: currentPage, pageSize: safePageSize };
}
