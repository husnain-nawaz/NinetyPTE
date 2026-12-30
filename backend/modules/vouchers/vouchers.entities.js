import { EntitySchema } from 'typeorm';

export const ExamVoucherOrders = new EntitySchema({
  name: 'exam_voucher_orders',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    payment_id: { type: 'int', unsigned: true, nullable: true },
    exam_type: { type: 'varchar', length: 64, default: 'PTE Academic' },
    country_code: { type: 'varchar', length: 16, default: 'PK' },
    voucher_code: { type: 'varchar', length: 80, nullable: true },
    discount_pkr: { type: 'int', unsigned: true, default: 7100 },
    status: { type: 'enum', enum: ['pending', 'issued', 'used', 'cancelled'], default: 'pending' },
    issued_at: { type: 'datetime', nullable: true },
    issued_by: { type: 'int', unsigned: true, nullable: true },
    expires_on: { type: 'date', nullable: true },
    staff_note: { type: 'varchar', length: 500, nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    trashed_at: { type: 'datetime', nullable: true },
  },
  indices: [{ name: 'uq_exam_voucher_payment', columns: ['payment_id'], unique: true }],
});

export const ExamVoucherStock = new EntitySchema({
  name: 'exam_voucher_stock',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    code: { type: 'varchar', length: 80, unique: true },
    exam_type: { type: 'varchar', length: 64 },
    country_code: { type: 'varchar', length: 16 },
    expires_on: { type: 'date', nullable: true },
    supplier_reference: { type: 'varchar', length: 120, nullable: true },
    created_by: { type: 'int', unsigned: true },
    order_id: { type: 'int', unsigned: true, nullable: true, unique: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});

export const MockVouchers = new EntitySchema({
  name: 'mock_vouchers',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    code: { type: 'varchar', length: 40, unique: true },
    plan_code: { type: 'varchar', length: 64 },
    payment_id: { type: 'int', unsigned: true, nullable: true },
    slot: { type: 'tinyint', unsigned: true },
    grant_key: { type: 'varchar', length: 36, nullable: true },
    allocated_by: { type: 'int', unsigned: true, nullable: true },
    staff_note: { type: 'varchar', length: 500, nullable: true },
    blueprint_code: { type: 'varchar', length: 64, nullable: true },
    redeemed_at: { type: 'datetime', nullable: true },
    revoked_at: { type: 'datetime', nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'uq_mock_voucher_payment_slot', columns: ['payment_id', 'slot'], unique: true },
    { name: 'uq_mock_voucher_grant_slot', columns: ['grant_key', 'slot'], unique: true },
    { name: 'idx_mock_voucher_user', columns: ['user_id', 'id'] },
  ],
});

export const VoucherNotifications = new EntitySchema({
  name: 'voucher_notifications',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    voucher_type: { type: 'enum', enum: ['pearson', 'mock'] },
    title: { type: 'varchar', length: 180 },
    message: { type: 'varchar', length: 500 },
    is_read: { type: 'boolean', default: false },
    dismissed: { type: 'boolean', default: false },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [{ name: 'idx_voucher_inbox_user', columns: ['user_id', 'dismissed', 'id'] }],
});
