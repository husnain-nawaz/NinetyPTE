import crypto from 'node:crypto';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { getDiscountSource } from '../discounts/discounts.model.js';

/**
 * Ensures referrals, promo coupons, and B2B institute sales lead tables exist in `u340392193_npte_promo`.
 */
export async function ensurePromoTables() {
  await ensureTables('promo', ['referral_profiles', 'referral_events', 'institute_sales_leads']);
  await getDiscountSource();
}

export async function getOrCreateReferralProfile(userId) {
  const source = await getDataSource('promo');
  const profile = source.getRepository('referral_profiles').createQueryBuilder()
    .select([
      'user_id AS userId', 'referral_code AS referralCode', 'points_balance AS pointsBalance',
      'total_invited AS totalInvited',
    ])
    .where('user_id = :userId', scalarFields({ userId }))
    .limit(1);
  const existing = await profile.getRawOne();
  if (existing) return existing;

  const generatedCode = `NPTE${String(userId)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  await source.createQueryBuilder().insert().into('referral_profiles')
    .values(scalarFields({
      user_id: userId,
      referral_code: generatedCode,
    }))
    .orIgnore()
    .updateEntity(false).execute();
  return profile.getRawOne();
}

export async function submitInstituteLead(payload) {
  const source = await getDataSource('promo');
  const res = await source.createQueryBuilder().insert().into('institute_sales_leads')
    .values(scalarFields({
      institute_name: payload.instituteName,
      contact_name: payload.contactName,
      email: payload.email,
      phone: payload.phone || null,
      seats_requested: Number(payload.seatsRequested) || 25,
      notes: payload.notes || null,
    }))
    .updateEntity(false).execute();
  return { leadId: res.raw.insertId };
}
