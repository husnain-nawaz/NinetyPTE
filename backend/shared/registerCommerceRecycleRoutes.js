import { IsNull, Not } from 'typeorm';
import { getDataSource } from '../config/database.js';
import { ensureTables } from '../database/schema.js';
import { requireSuperAdmin } from '../modules/auth/auth.middleware.js';
import { writeAdminAuditLog } from '../modules/logs/logs.model.js';
import { asyncHandler, sendError, sendSuccess } from './apiResponse.js';
import { readCommerceRecordId } from './commerceRecords.js';

export function registerCommerceRecycleRoutes(router, { path, dbKey, table, pauseOnTrash }) {
  const change = (trash) => asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const id = readCommerceRecordId(req.params.id);
    if (!id) return sendError(res, 'Invalid record ID.');
    await ensureTables(dbKey, [table]);
    const records = (await getDataSource(dbKey)).getRepository(table);
    const result = await records.update(
      { id, trashed_at: trash ? IsNull() : Not(IsNull()) },
      { trashed_at: trash ? new Date() : null, ...(trash && pauseOnTrash) },
    );
    if (!result.affected) return sendError(res, trash ? 'Record is unavailable or already in the recycle bin.' : 'Record not found in the recycle bin.', 404);
    writeAdminAuditLog({
      adminUserId: req.user.id,
      action: trash ? 'trash_commerce_record' : 'restore_commerce_record',
      targetType: table,
      targetKey: String(id),
      ipAddress: req.ip,
    }).catch(() => {});
    return sendSuccess(res, { id }, trash ? 'Moved to the recycle bin.' : 'Record restored.');
  });
  router.delete(`${path}/:id`, requireSuperAdmin, change(true));
  router.post(`${path}/:id/restore`, requireSuperAdmin, change(false));
}
