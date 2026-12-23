import { EntitySchema } from 'typeorm';

export const PromoCoupons = new EntitySchema({
  name: 'promo_coupons',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    code: { type: 'varchar', length: 48, unique: true },
    discount_type: { type: 'enum', enum: ['percent', 'fixed'], default: 'percent' },
    discount_value: { type: 'decimal', precision: 8, scale: 2, default: 10 },
    max_uses: { type: 'int', unsigned: true, nullable: true },
    used_count: { type: 'int', unsigned: true, default: 0 },
    expires_at: { type: 'datetime', nullable: true },
    is_active: { type: 'tinyint', width: 1, default: 1 },
    trashed_at: { type: 'datetime', nullable: true },
  },
});
