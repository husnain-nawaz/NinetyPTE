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
    used_count: { type: 'int', unsigned: true, default: 0 },
    starts_at: { type: 'datetime', nullable: true },
    expires_at: { type: 'datetime', nullable: true },
    is_active: { type: 'tinyint', width: 1, default: 1 },
    trashed_at: { type: 'datetime', nullable: true },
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
