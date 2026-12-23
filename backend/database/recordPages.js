import { getDataSource } from '../config/database.js';
import { ensureTables } from './schema.js';

export async function readRecordPage(dbKey, table, select, { page, pageSize }) {
  const safePageSize = Math.min(Math.max(Math.trunc(Number(pageSize)) || 20, 1), 50);
  const requestedPage = Math.max(Math.trunc(Number(page)) || 1, 1);
  const source = await getDataSource(dbKey);
  const repository = source.getRepository(table);
  const total = await repository.count().catch(async (error) => {
    if ((error.driverError?.code || error.code) !== 'ER_NO_SUCH_TABLE') throw error;
    await ensureTables(dbKey, [table]);
    return repository.count();
  });
  if (total === 0) return { items: [], total, totalPages: 1, page: 1, pageSize: safePageSize };
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const currentPage = Math.min(requestedPage, totalPages);
  const items = await repository.find({
    select: Object.fromEntries(select.map((field) => [field, true])),
    order: { id: 'DESC' },
    skip: (currentPage - 1) * safePageSize,
    take: safePageSize,
  });
  return { items, total, totalPages, page: currentPage, pageSize: safePageSize };
}
