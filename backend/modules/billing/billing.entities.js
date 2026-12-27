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
