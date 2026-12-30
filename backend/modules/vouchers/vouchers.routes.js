import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { VOUCHER_PERMISSIONS } from '../../shared/dashboardPermissions.js';
import { registerCommerceRecycleRoutes } from '../../shared/registerCommerceRecycleRoutes.js';
import { requireDashboardPermission, requireStudentPortal, requireSuperAdmin } from '../auth/auth.middleware.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import { createPearsonStock, listExamVoucherOrders, listPearsonStock, listStudentExamVouchers, saveExamVoucherOrder } from './vouchers.model.js';
import { grantMockVoucherPack, listMockVoucherRecords, listStudentMockVouchers, revokeMockVoucher } from './mockVouchers.model.js';
import { searchVoucherStudents } from './voucherRecords.js';

const vouchersRouter = Router();
const managePearson = requireDashboardPermission(...VOUCHER_PERMISSIONS.managePearson);
const readPearson = requireDashboardPermission(...VOUCHER_PERMISSIONS.pearson);
const readMock = requireDashboardPermission(...VOUCHER_PERMISSIONS.mock);

function privateRoute(handler) {
  return asyncHandler((req, res) => {
    res.set('Cache-Control', 'private, no-store');
    return handler(req, res);
  });
}

function audit(req, action, targetType, id, details = {}) {
  writeAdminAuditLog({ adminUserId: req.user.id, action, targetType, targetKey: String(id), details, ipAddress: req.ip }).catch(() => {});
}

const saveVoucher = privateRoute(async (req, res) => {
  const creating = req.method === 'POST';
  const id = creating ? null : readCommerceRecordId(req.params.id);
  if (!creating && !id) return sendError(res, 'Invalid voucher order ID.');
  const order = await saveExamVoucherOrder(req.body || {}, id, req.user.id);
  audit(req, creating ? 'create_exam_voucher_order' : 'update_exam_voucher_order', 'exam_voucher_orders', order.id, { status: order.status });
  return sendSuccess(res, order, 'Voucher order saved.', creating ? 201 : 200);
});

vouchersRouter.post('/admin/voucher-orders', managePearson, saveVoucher);
vouchersRouter.patch('/admin/voucher-orders/:id', managePearson, saveVoucher);
registerCommerceRecycleRoutes(vouchersRouter, { path: '/admin/voucher-orders', dbKey: 'billing', table: 'exam_voucher_orders' });

vouchersRouter.get('/admin/voucher-orders', readPearson, privateRoute(async (req, res) => sendSuccess(res, await listExamVoucherOrders(req.query))));
vouchersRouter.get('/admin/voucher-students', managePearson, privateRoute(async (req, res) => sendSuccess(res, await searchVoucherStudents(req.query.search))));
vouchersRouter.get('/admin/pearson-stock', readPearson, privateRoute(async (req, res) => sendSuccess(res, await listPearsonStock(req.query))));
vouchersRouter.post('/admin/pearson-stock', managePearson, privateRoute(async (req, res) => {
  const stock = await createPearsonStock(req.body || {}, req.user.id);
  audit(req, 'add_pearson_voucher_stock', 'exam_voucher_stock', stock.id);
  return sendSuccess(res, stock, 'Pearson voucher added to inventory.', 201);
}));

vouchersRouter.get('/admin/mock-vouchers', readMock, privateRoute(async (req, res) => sendSuccess(res, await listMockVoucherRecords(req.query))));
vouchersRouter.post('/admin/mock-vouchers/grant', requireSuperAdmin, privateRoute(async (req, res) => {
  const allocation = await grantMockVoucherPack(req.user.id, req.body || {});
  if (!allocation.alreadyAllocated) audit(req, 'grant_mock_vouchers', 'users', allocation.userId, { count: allocation.count });
  return sendSuccess(res, allocation, 'Mock test vouchers allocated.', allocation.alreadyAllocated ? 200 : 201);
}));
vouchersRouter.patch('/admin/mock-vouchers/:id/revoke', requireSuperAdmin, privateRoute(async (req, res) => {
  const id = readCommerceRecordId(req.params.id);
  if (!id) return sendError(res, 'Invalid voucher ID.');
  await revokeMockVoucher(id);
  audit(req, 'revoke_mock_voucher', 'mock_vouchers', id);
  return sendSuccess(res, { id }, 'Mock test voucher revoked.');
}));

vouchersRouter.get('/my-vouchers/pearson', requireStudentPortal, privateRoute(async (req, res) => (
  sendSuccess(res, await listStudentExamVouchers(req.user.id, req.query))
)));
vouchersRouter.get('/my-vouchers/mock', requireStudentPortal, privateRoute(async (req, res) => (
  sendSuccess(res, await listStudentMockVouchers(req.user.id, req.query))
)));

export default vouchersRouter;
