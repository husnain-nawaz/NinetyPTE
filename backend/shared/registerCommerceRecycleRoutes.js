import { IsNull, Not } from 'typeorm';
import { getDataSource } from '../config/database.js';
import { ensureTables } from '../database/schema.js';
import { requireSuperAdmin } from '../modules/auth/auth.middleware.js';
import { writeAdminAuditLog } from '../modules/logs/logs.model.js';
import { asyncHandler, sendError, sendSuccess } from './apiResponse.js';
import { readCommerceRecordId } from './commerceRecords.js';

export function registerCommerceRecycleRoutes(router, { path, dbKey, table, pauseOnTrash, eligibleRecords }) {
  const change = (action, message) => asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const id = readCommerceRecordId(req.params.id);
    if (!id) return sendError(res, 'Invalid record ID.');
    await ensureTables(dbKey, [table]);
    const records = (await getDataSource(dbKey)).getRepository(table);
    const trash = action === 'trash';
    const where = { ...eligibleRecords, id, trashed_at: trash ? IsNull() : Not(IsNull()) };
    const result = action === 'purge' ? await records.delete(where) : await records.update(where, {
      trashed_at: trash ? new Date() : null, ...(trash && pauseOnTrash),
    });
    if (!result.affected) return sendError(res, trash ? 'Record is unavailable or already in the recycle bin.' : 'Record not found in the recycle bin.', 404);
    writeAdminAuditLog({
      adminUserId: req.user.id,
      action: `${action}_commerce_record`,
      targetType: table,
      targetKey: String(id),
      ipAddress: req.ip,
    }).catch(() => {});
    return sendSuccess(res, { id }, message);
  });
  router.delete(`${path}/:id`, requireSuperAdmin, change('trash', 'Moved to the Recycle Bin.'));
  router.post(`${path}/:id/restore`, requireSuperAdmin, change('restore', 'Record restored.'));
  router.delete(`${path}/recycle-bin/:id`, requireSuperAdmin, change('purge', 'Record permanently deleted.'));
}
