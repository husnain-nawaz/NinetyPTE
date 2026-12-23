import { EntitySchema } from 'typeorm';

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
    trashed_at: { type: 'datetime', nullable: true },
  },
});
