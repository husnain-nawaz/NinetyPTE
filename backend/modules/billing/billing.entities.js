import { EntitySchema } from 'typeorm';

export const SubscriptionPlans = new EntitySchema({
  name: 'subscription_plans',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    plan_code: { type: 'varchar', length: 64, unique: true },
    name: { type: 'varchar', length: 120 },
    duration_days: { type: 'int', unsigned: true, default: 30 },
    price_pkr: { type: 'int', unsigned: true, default: 0 },
    price_usd: { type: 'decimal', precision: 8, scale: 2, default: 0 },
    features_json: { type: 'longtext', nullable: true },
    is_active: { type: 'tinyint', width: 1, default: 1 },
  },
});

export const UserSubscriptions = new EntitySchema({
  name: 'user_subscriptions',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    plan_code: { type: 'varchar', length: 64 },
    status: { type: 'enum', enum: ['active', 'expired', 'cancelled'], default: 'active' },
    starts_at: { type: 'datetime' },
    expires_at: { type: 'datetime' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'idx_sub_user', columns: ['user_id', 'expires_at'] },
  ],
});

export const PaymentTransactions = new EntitySchema({
  name: 'payment_transactions',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    plan_code: { type: 'varchar', length: 64 },
    provider: { type: 'varchar', length: 48, default: 'local' },
    provider_ref: { type: 'varchar', length: 120, nullable: true },
    amount: { type: 'decimal', precision: 10, scale: 2, default: 0 },
    currency: { type: 'varchar', length: 12, default: 'PKR' },
    status: { type: 'enum', enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
    metadata_json: { type: 'longtext', nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
  indices: [
    { name: 'idx_tx_user', columns: ['user_id', 'created_at'] },
  ],
});

export const ExamVoucherOrders = new EntitySchema({
  name: 'exam_voucher_orders',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    exam_type: { type: 'varchar', length: 64, default: 'PTE Academic' },
    country_code: { type: 'varchar', length: 16, default: 'PK' },
    voucher_code: { type: 'varchar', length: 80, nullable: true },
    discount_pkr: { type: 'int', unsigned: true, default: 7100 },
    status: { type: 'enum', enum: ['pending', 'issued', 'used', 'cancelled'], default: 'pending' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});
