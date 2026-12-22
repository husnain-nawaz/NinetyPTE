import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { EXAM_VOUCHER_TYPES, MAX_COMMERCE_INTEGER, readCommerceRecordId } from '../../shared/commerceRecords.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { findUserById } from '../auth/auth.model.js';

const voucherCountries = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

function voucherError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

export async function saveExamVoucherOrder(payload, id = null) {
  const { userId, examType, countryCode, discountPkr, voucherCode = '' } = payload ?? {};
  const country = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : '';
  const code = typeof voucherCode === 'string' ? voucherCode.trim() : null;

  if (code === null || code.length > 80 || /\p{Cc}/u.test(code)) {
    throw voucherError('Enter a voucher code of up to 80 characters.');
  }
  if (!Number.isInteger(discountPkr) || discountPkr < 0 || discountPkr > MAX_COMMERCE_INTEGER) {
    throw voucherError('Enter a whole PKR discount amount of zero or more.');
  }
  const ownerId = id === null ? readCommerceRecordId(userId) : null;
  if (id === null) {
    if (!code) throw voucherError('Enter the voucher code supplied for this exam.');
    if (!ownerId || !await findUserById(ownerId)) throw voucherError('Enter the ID of an existing user.');
  }

  await ensureTables('billing', ['exam_voucher_orders']);
  const source = await getDataSource('billing');
  try {
    return await source.transaction('SERIALIZABLE', async (manager) => {
      const orders = manager.getRepository('exam_voucher_orders');
      const current = id === null ? null : await orders.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (id !== null && !current) throw voucherError('Voucher order not found.', 404);
      if (current && !['pending', 'issued'].includes(current.status)) {
        throw voucherError('This voucher order is no longer editable.', 409);
      }
      if (!EXAM_VOUCHER_TYPES.includes(examType) && (!current || examType !== current.exam_type)) {
        throw voucherError('Choose a PTE exam type.');
      }
      const validCountry = /^[A-Z]{2}$/.test(country) && country !== 'ZZ' && voucherCountries.of(country);
      if (!validCountry && country !== current?.country_code) throw voucherError('Choose a valid country.');
      if (code && (current?.status === 'issued' || current?.voucher_code)) {
        throw voucherError('This order already has a voucher code. Refresh to see its current status.', 409);
      }
      if (code && await orders.existsBy({ voucher_code: code })) {
        throw voucherError('This voucher code has already been recorded.', 409);
      }
      const fields = { exam_type: examType, country_code: country, discount_pkr: discountPkr };
      if (code) Object.assign(fields, { voucher_code: code, status: 'issued' });
      if (current) {
        await orders.update(current.id, fields);
        return { id: current.id, status: fields.status ?? current.status };
      }
      const result = await orders.insert({ ...fields, user_id: ownerId });
      return { id: result.identifiers[0].id, status: 'issued' };
    });
  } catch (error) {
    const errorCode = error.driverError?.code || error.code;
    if (['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(errorCode)) {
      throw voucherError('Another voucher order is being saved. Refresh and try again.', 409);
    }
    throw error;
  }
}

/**
 * Ensures subscription plans, active user memberships, transactions, and exam vouchers exist in `u340392193_npte_billing`.
 */
export async function ensureBillingTables() {
  await ensureTables('billing', ['subscription_plans', 'user_subscriptions', 'payment_transactions', 'exam_voucher_orders']);
  const source = await getDataSource('billing');

  const starterPlans = [
    ['plan_10d', '10 Days Sprint Plan', 10, 2900, 12.0, ['AI Scoring', 'Unlimited Practice', '3 Full Mock Tests']],
    ['plan_30d', '30 Days Pro Plan', 30, 5500, 22.0, ['AI Scoring', 'Unlimited Practice', '15 Full Mock Tests', 'Weekly Predictions']],
    ['plan_60d', '60 Days Premium Plan', 60, 8900, 35.0, ['AI Scoring', 'Unlimited Practice', '30 Full Mock Tests', 'Weekly Predictions']],
    ['plan_90d', '90 Days Ultimate Plan', 90, 11900, 46.0, ['All Features', '50 Full Mock Tests', 'Priority Support']],
  ];

  await Promise.all(
    starterPlans.map(([code, name, days, pkr, usd, features]) =>
      source.createQueryBuilder().insert().into('subscription_plans')
        .values(scalarFields({
          plan_code: code,
          name,
          duration_days: days,
          price_pkr: pkr,
          price_usd: usd,
          features_json: serializeJsonParam(features, []),
        }))
        .orIgnore()
        .updateEntity(false).execute()
    )
  );
}

export async function listSubscriptionPlans() {
  const source = await getDataSource('billing');
  const rows = await source.getRepository('subscription_plans').createQueryBuilder()
    .select([
      'id', 'plan_code AS planCode', 'name',
      'duration_days AS durationDays', 'price_pkr AS pricePkr', 'price_usd AS priceUsd',
      'features_json AS features',
    ])
    .where('is_active = 1')
    .orderBy('duration_days', 'ASC')
    .getRawMany();
  return rows.map((row) => ({ ...row, features: parseJsonColumn(row.features, []) }));
}

export async function getUserActiveSubscription(userId) {
  const source = await getDataSource('billing');
  const rows = await source.getRepository('user_subscriptions').createQueryBuilder()
    .select([
      'id', 'plan_code AS planCode', 'status',
      'starts_at AS startsAt', 'expires_at AS expiresAt', 'created_at AS createdAt',
    ])
    .where('user_id = :userId', scalarFields({ userId }))
    .orderBy('id', 'DESC')
    .limit(1)
    .getRawMany();
  return rows[0] || null;
}

export async function createPaymentOrder(userId, payload) {
  const source = await getDataSource('billing');
  const res = await source.createQueryBuilder().insert().into('payment_transactions')
    .values(scalarFields({
      user_id: userId,
      plan_code: payload.planCode || 'plan_30d',
      provider: payload.provider || 'local',
      provider_ref: payload.providerRef || null,
      amount: Number(payload.amount) || 0,
      currency: payload.currency || 'PKR',
      status: 'pending',
      metadata_json: serializeJsonParam(payload.metadata, {}),
    }))
    .updateEntity(false).execute();
  return { transactionId: res.raw.insertId };
}
