import { EntitySchema } from 'typeorm';

export const PromoCoupons = new EntitySchema({
  name: 'promo_coupons',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    code: { type: 'varchar', length: 48, unique: true },
    discount_type: { type: 'enum', enum: ['percent', 'fixed'], default: 'percent' },
    discount_value: { type: 'decimal', precision: 8, scale: 2, default: 10 },
    max_uses: { type: 'int', unsigned: true, nullable: true },
    max_uses_per_user: { type: 'int', unsigned: true, nullable: true },
    audience: { type: 'enum', enum: ['everyone', 'new_users', 'returning_buyers', 'selected_users'], default: 'everyone' },
    new_user_days: { type: 'smallint', unsigned: true, nullable: true },
    eligible_user_ids: { type: 'simple-json', nullable: true },
    used_count: { type: 'int', unsigned: true, default: 0 },
    starts_at: { type: 'datetime', nullable: true },
    expires_at: { type: 'datetime', nullable: true },
    is_active: { type: 'tinyint', width: 1, default: 1 },
    is_draft: { type: 'tinyint', width: 1, default: 0 },
    system_key: { type: 'varchar', length: 24, nullable: true, unique: true },
    trashed_at: { type: 'datetime', nullable: true },
  },
});

export const DiscountCodeReservations = new EntitySchema({
  name: 'discount_code_reservations',
  columns: {
    code: { type: 'varchar', length: 48, primary: true },
  },
});

export const DiscountRedemptions = new EntitySchema({
  name: 'discount_redemptions',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    coupon_id: { type: 'int', unsigned: true },
    coupon_code: { type: 'varchar', length: 48 },
    user_id: { type: 'int', unsigned: true },
    promotion_id: { type: 'varchar', length: 64, nullable: true },
    promotion_name: { type: 'varchar', length: 80, nullable: true },
    promotion_placement: { type: 'varchar', length: 24, nullable: true },
    source_type: { type: 'enum', enum: ['paid_payment', 'external'] },
    payment_id: { type: 'int', unsigned: true, nullable: true },
    reference: { type: 'varchar', length: 120 },
    active_reference: { type: 'varchar', length: 132, nullable: true, unique: true },
    amount_saved: { type: 'decimal', precision: 10, scale: 2, nullable: true },
    currency: { type: 'varchar', length: 12, nullable: true },
    discount_type: { type: 'enum', enum: ['percent', 'fixed'] },
    discount_value: { type: 'decimal', precision: 8, scale: 2 },
    total_limit: { type: 'int', unsigned: true, nullable: true },
    per_user_limit: { type: 'int', unsigned: true, nullable: true },
    audience: { type: 'enum', enum: ['everyone', 'new_users', 'returning_buyers', 'selected_users'], default: 'everyone' },
    welcome_user_id: { type: 'int', unsigned: true, nullable: true, unique: true },
    offer_id: { type: 'int', unsigned: true, nullable: true },
    redeemed_at: { type: 'datetime' },
    recorded_by: { type: 'int', unsigned: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    voided_at: { type: 'datetime', nullable: true },
    voided_by: { type: 'int', unsigned: true, nullable: true },
    void_reason: { type: 'varchar', length: 300, nullable: true },
  },
  indices: [
    { name: 'idx_discount_uses_coupon_user', columns: ['coupon_id', 'user_id', 'voided_at'] },
    { name: 'idx_discount_uses_user', columns: ['user_id', 'id'] },
    { name: 'idx_discount_uses_promotion', columns: ['promotion_id', 'coupon_id'] },
  ],
});

export const SystemDiscountOffers = new EntitySchema({
  name: 'system_discount_offers',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    user_id: { type: 'int', unsigned: true },
    coupon_id: { type: 'int', unsigned: true },
    subscription_id: { type: 'int', unsigned: true, default: 0 },
    recommended_plan_code: { type: 'varchar', length: 64 },
    last_shown_at: { type: 'datetime', precision: 3, nullable: true },
    impressions: { type: 'int', unsigned: true, default: 0 },
    dismissed_at: { type: 'datetime', precision: 3, nullable: true },
  },
  indices: [
    { name: 'uq_system_offer_cycle', columns: ['user_id', 'coupon_id', 'subscription_id'], unique: true },
    { name: 'idx_system_offers_coupon', columns: ['coupon_id'] },
  ],
});
