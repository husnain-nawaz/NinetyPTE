import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';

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
