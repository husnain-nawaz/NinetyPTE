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
    created_at: { type: 'timestamp', precision: 3, default: () => 'CURRENT_TIMESTAMP(3)' },
  },
  indices: [
    { name: 'idx_sub_user', columns: ['user_id', 'expires_at'] },
  ],
});

export const MockPackUnlocks = new EntitySchema({
  name: 'mock_pack_unlocks',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    blueprint_code: { type: 'varchar', length: 64 },
  },
  uniques: [{ name: 'uq_mock_pack_user_blueprint', columns: ['user_id', 'blueprint_code'] }],
});

export const BillingAccountLocks = new EntitySchema({
  name: 'billing_account_locks',
  columns: { user_id: { type: 'int', unsigned: true, primary: true } },
});

export const PaymentConfirmations = new EntitySchema({
  name: 'payment_confirmations',
  columns: {
    payment_id: { type: 'int', unsigned: true, primary: true },
    user_id: { type: 'int', unsigned: true },
    subscription_id: { type: 'int', unsigned: true, nullable: true, unique: true },
    plan_code: { type: 'varchar', length: 64 },
    amount: { type: 'decimal', precision: 10, scale: 2 },
    currency: { type: 'varchar', length: 12 },
    receipt_reference: { type: 'varchar', length: 120, nullable: true, unique: true },
    confirmed_by: { type: 'int', unsigned: true },
    confirmed_at: { type: 'datetime', precision: 3 },
    discount_coupon_id: { type: 'int', unsigned: true, nullable: true },
    discount_account_key: { type: 'int', unsigned: true, nullable: true },
    welcome_discount_account_key: { type: 'int', unsigned: true, nullable: true },
  },
  indices: [
    { name: 'idx_payment_confirmation_user', columns: ['user_id', 'confirmed_at'] },
    { name: 'uq_payment_confirmation_discount', columns: ['discount_account_key', 'discount_coupon_id'], unique: true },
    { name: 'uq_payment_confirmation_welcome', columns: ['welcome_discount_account_key'], unique: true },
  ],
});

export const ReferralRewards = new EntitySchema({
  name: 'referral_rewards',
  columns: {
    payment_id: { type: 'int', unsigned: true, primary: true },
    user_id: { type: 'int', unsigned: true },
    referred_user_id: { type: 'int', unsigned: true, nullable: true, unique: true },
    referral_code: { type: 'varchar', length: 32 },
    plan_code: { type: 'varchar', length: 64 },
    days: { type: 'int', unsigned: true },
    awarded_at: { type: 'datetime', precision: 3 },
  },
  indices: [{ name: 'idx_referral_rewards_user', columns: ['user_id', 'awarded_at'] }],
});
