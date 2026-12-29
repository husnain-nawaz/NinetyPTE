import { Router } from 'express';
import { readRecordPage } from '../../database/recordPages.js';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { registerCommerceRecycleRoutes } from '../../shared/registerCommerceRecycleRoutes.js';
import { requireDashboardPermission } from '../auth/auth.middleware.js';
import { loadAccountNumbers } from '../auth/accountNumbers.model.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { saveExamVoucherOrder } from './vouchers.model.js';

const vouchersRouter = Router();
const manageVouchers = requireDashboardPermission('vouchers.manage');

const saveVoucher = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const creating = req.method === 'POST';
  const id = creating ? null : readCommerceRecordId(req.params.id);
  if (!creating && !id) return sendError(res, 'Invalid voucher order ID.');
  const order = await saveExamVoucherOrder(req.body, id);
  writeAdminAuditLog({
    adminUserId: req.user.id,
    action: creating ? 'create_exam_voucher_order' : 'update_exam_voucher_order',
    targetType: 'exam_voucher_orders',
    targetKey: String(order.id),
    details: { status: order.status },
    ipAddress: req.ip,
  }).catch(() => {});
  return sendSuccess(res, order, 'Voucher order saved.', creating ? 201 : 200);
});

vouchersRouter.post('/admin/voucher-orders', manageVouchers, saveVoucher);
vouchersRouter.patch('/admin/voucher-orders/:id', manageVouchers, saveVoucher);
registerCommerceRecycleRoutes(vouchersRouter, { path: '/admin/voucher-orders', dbKey: 'billing', table: 'exam_voucher_orders' });

vouchersRouter.get(
  '/admin/voucher-orders',
  requireDashboardPermission('vouchers'),
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const orders = await readRecordPage('billing', 'exam_voucher_orders', [
      'id', 'user_id', 'exam_type', 'country_code', 'discount_pkr', 'status', 'created_at',
    ], req.query);
    const numbers = await loadAccountNumbers(orders.items.map(({ user_id }) => user_id));
    return sendSuccess(res, { ...orders, items: orders.items.map((order) => ({
      ...order, accountNumber: numbers.get(Number(order.user_id)) ?? null,
    })) });
  })
);

export default vouchersRouter;
