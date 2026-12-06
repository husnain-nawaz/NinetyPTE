import { EntitySchema } from 'typeorm';

export const ReferralProfiles = new EntitySchema({
  name: 'referral_profiles',
  columns: {
    user_id: { type: 'int', unsigned: true, primary: true },
    referral_code: { type: 'varchar', length: 32, unique: true },
    points_balance: { type: 'int', unsigned: true, default: 0 },
    total_invited: { type: 'int', unsigned: true, default: 0 },
    updated_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
  },
});

export const ReferralEvents = new EntitySchema({
  name: 'referral_events',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    referrer_user_id: { type: 'int', unsigned: true },
    referred_user_id: { type: 'int', unsigned: true },
    points_awarded: { type: 'int', unsigned: true, default: 4 },
    status: { type: 'enum', enum: ['pending', 'credited'], default: 'pending' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});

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
  },
});

export const InstituteSalesLeads = new EntitySchema({
  name: 'institute_sales_leads',
  columns: {
    id: { type: 'int', unsigned: true, primary: true, generated: 'increment' },
    institute_name: { type: 'varchar', length: 180 },
    contact_name: { type: 'varchar', length: 120 },
    email: { type: 'varchar', length: 190 },
    phone: { type: 'varchar', length: 48, nullable: true },
    seats_requested: { type: 'int', unsigned: true, default: 25 },
    notes: { type: 'text', nullable: true },
    status: { type: 'enum', enum: ['new', 'contacted', 'closed'], default: 'new' },
    created_at: { type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' },
  },
});
