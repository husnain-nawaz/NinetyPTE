import crypto from 'node:crypto';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { normalizeReferralCode, SIGNUP_REFERRAL_PREFIX } from '../../shared/referralRewards.js';
import { readPremiumAccounts } from '../billing/premiumAccess.model.js';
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
    .select(['user_id AS userId', 'referral_code AS referralCode'])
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

export async function readStudentReferral(userId) {
  const auth = await getDataSource('auth');
  const [[account], access] = await Promise.all([
    readWithSchemaRecovery(() => auth.query('SELECT referral_code AS referralCode FROM users WHERE id = ?', [userId]),
      () => ensureTables('auth', ['users'])), readPremiumAccounts([userId]),
  ]);
  const referralCode = account?.referralCode ?? (await readWithSchemaRecovery(() => getOrCreateReferralProfile(userId),
    () => ensureTables('promo', ['referral_profiles'])))?.referralCode;
  return { referralCode, ...access.get(Number(userId)).referral };
}

export async function resolveSignupReferral(value) {
  if (value == null || value === '') return {};
  const code = normalizeReferralCode(value);
  if (code) {
    const auth = await getDataSource('auth');
    if (code.startsWith(SIGNUP_REFERRAL_PREFIX)) {
      const [owner] = await auth.query('SELECT id FROM users WHERE referral_code = ? AND account_deleted_at IS NULL', [code]);
      if (owner) return { referrerUserId: owner.id, signupReferralCode: code };
    } else {
      const promo = await getDataSource('promo');
      const [profile] = await readWithSchemaRecovery(() => promo.query(
        'SELECT user_id AS id FROM referral_profiles WHERE referral_code = ? LIMIT 1', [code]),
      () => ensureTables('promo', ['referral_profiles']));
      if (profile) {
        const [account] = await auth.query('SELECT id FROM users WHERE id = ? AND account_deleted_at IS NULL', [profile.id]);
        if (account) return { referrerUserId: account.id, signupReferralCode: code };
      }
    }
  }
  throw Object.assign(new Error('This referral link is invalid or unavailable. You can remove the code to continue.'), { statusCode: 400 });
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
