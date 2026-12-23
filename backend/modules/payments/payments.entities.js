import { EntitySchema } from 'typeorm';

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
    checkout_key: { type: 'varchar', length: 36, nullable: true, unique: true },
    discount_coupon_id: { type: 'int', unsigned: true, nullable: true },
    discount_code: { type: 'varchar', length: 48, nullable: true },
    discount_saved: { type: 'decimal', precision: 10, scale: 2, nullable: true },
    discount_offer_id: { type: 'int', unsigned: true, nullable: true },
    metadata_json: { type: 'longtext', nullable: true },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
    trashed_at: { type: 'datetime', nullable: true },
  },
  indices: [
    { name: 'idx_tx_user', columns: ['user_id', 'created_at'] },
  ],
});
