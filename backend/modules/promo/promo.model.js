import crypto from 'node:crypto';
import { In, IsNull } from 'typeorm';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { User } from '../auth/user.entity.js';
import { getDiscountSource } from '../discounts/discounts.model.js';

const referralProfileColumns = [
  'user_id AS userId', 'referral_code AS referralCode', 'points_balance AS pointsBalance',
  'total_invited AS totalInvited',
];
const referralPageSize = 20;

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
    .select(referralProfileColumns)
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

export async function listReferralProfiles({ beforeId, search, userId }) {
  const [promo, auth] = await Promise.all([getDataSource('promo'), getDataSource('auth')]);
  const profiles = promo.getRepository('referral_profiles').createQueryBuilder()
    .select(referralProfileColumns)
    .orderBy('user_id', 'DESC')
    .limit(referralPageSize + 1);
  if (userId) profiles.where('user_id = :userId', { userId });
  else if (search) profiles.where("referral_code LIKE :code ESCAPE '='", { code: `${search.replace(/[=%_]/g, '=$&')}%` });

  // Auth and referral data can live on separate servers. Filter by current accounts in batches.
  const items = [];
  let cursor = beforeId;
  while (items.length <= referralPageSize) {
    const query = profiles.clone();
    if (cursor) query.andWhere('user_id < :cursor', { cursor });
    const rows = await query.getRawMany();
    if (!rows.length) break;
    const accounts = await auth.getRepository(User).find({
      select: { id: true },
      where: { id: In(rows.map(row => row.userId)), deletedAt: IsNull() },
    });
    const currentIds = new Set(accounts.map(account => String(account.id)));
    items.push(...rows.filter(row => currentIds.has(String(row.userId))));
    if (rows.length <= referralPageSize) break;
    cursor = rows.at(-1).userId;
  }

  const page = items.slice(0, referralPageSize);
  return { items: page, nextBeforeId: items.length > referralPageSize ? page.at(-1).userId : null };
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
