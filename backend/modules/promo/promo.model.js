import crypto from 'node:crypto';
import { In } from 'typeorm';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { MAX_COMMERCE_INTEGER } from '../../shared/commerceRecords.js';

function couponError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

export async function saveAdminCoupon(payload, id = null) {
  const { code, discountType, discountValue, maxUses = null, expiresAt = null, enabled } = payload ?? {};
  const normalizedCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  const amount = typeof discountValue === 'number' || typeof discountValue === 'string' ? String(discountValue) : '';
  const expiry = typeof expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(expiresAt)
    ? new Date(expiresAt)
    : null;

  if (id === null && !/^[A-Z0-9][A-Z0-9_-]{0,47}$/.test(normalizedCode)) {
    throw couponError('Enter a code using up to 48 letters, numbers, hyphens, or underscores.');
  }
  if (!['percent', 'fixed'].includes(discountType) || !/^\d{1,6}(?:\.\d{1,2})?$/.test(amount)
    || Number(amount) <= 0 || (discountType === 'percent' && Number(amount) > 100)) {
    throw couponError('Enter a positive discount with up to 2 decimal places. Percent discounts can be up to 100%.');
  }
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses <= 0 || maxUses > MAX_COMMERCE_INTEGER)) {
    throw couponError('Enter a positive whole usage limit or leave it blank.');
  }
  if (expiresAt !== null && (!expiry || expiry.getUTCFullYear() < 1000 || !Number.isFinite(expiry.getTime()) || expiry.toISOString() !== expiresAt)) {
    throw couponError('Choose a valid expiry date and time.');
  }
  if (typeof enabled !== 'boolean') throw couponError('Choose whether the discount is enabled.');

  const fields = {
    discount_type: discountType, discount_value: amount, max_uses: maxUses, expires_at: expiry, is_active: enabled ? 1 : 0,
  };
  await ensureTables('promo', ['promo_coupons']);
  const coupons = (await getDataSource('promo')).getRepository('promo_coupons');
  if (id !== null) {
    const updated = await coupons.update(id, fields);
    if (!updated.affected && !await coupons.existsBy({ id })) throw couponError('Discount code not found.', 404);
    return { id };
  }
  try {
    const result = await coupons.insert({ code: normalizedCode, ...fields });
    return { id: result.identifiers[0].id };
  } catch (error) {
    if ((error.driverError?.code || error.code) === 'ER_DUP_ENTRY') {
      throw couponError('A discount with this code already exists.', 409);
    }
    throw error;
  }
}

/**
 * Ensures referrals, promo coupons, and B2B institute sales lead tables exist in `u340392193_npte_promo`.
 */
export async function ensurePromoTables() {
  await ensureTables('promo', ['referral_profiles', 'referral_events', 'promo_coupons', 'institute_sales_leads']);
}

export async function readPromotionDiscounts(ids) {
  if (ids?.length === 0) return [];
  await ensureTables('promo', ['promo_coupons']);
  const source = await getDataSource('promo');
  return source.getRepository('promo_coupons').find({
    select: {
      id: true, code: true, discount_type: true, discount_value: true,
      is_active: true, expires_at: true, max_uses: true, used_count: true,
    },
    ...(ids && { where: { id: In(ids) } }),
    order: { code: 'ASC' },
  });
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

export async function validatePromoCoupon(code) {
  const source = await getDataSource('promo');
  const rows = await source.getRepository('promo_coupons').createQueryBuilder()
    .select([
      'code', 'discount_type AS discountType', 'discount_value AS discountValue',
      'max_uses AS maxUses', 'used_count AS usedCount', 'expires_at AS expiresAt',
    ])
    .where('UPPER(code) = UPPER(:code) AND is_active = 1', scalarFields({ code: String(code || '').trim() }))
    .andWhere('(expires_at IS NULL OR expires_at > :now)', { now: new Date() })
    .andWhere('(max_uses IS NULL OR used_count < max_uses)')
    .limit(1)
    .getRawMany();
  return rows[0] || null;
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
