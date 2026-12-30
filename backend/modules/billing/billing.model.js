import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { findDirectoryAccount } from '../auth/auth.model.js';
import { readAccountOrders } from '../payments/paymentHistory.model.js';
import { getPremiumBillingSource, readPremiumAccounts } from './premiumAccess.model.js';
import { checkoutProductName } from '../../shared/checkoutProducts.js';

/**
 * Ensures subscription plans, active user memberships, transactions, and exam vouchers exist in `u340392193_npte_billing`.
 */
export async function ensureBillingTables() {
  const source = await getPremiumBillingSource();
  await ensureTables('billing', ['exam_voucher_orders']);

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

export async function getDashboardMembership(user) {
  const staffAccess = user.role === 'superadmin' || Boolean((await findDirectoryAccount(user.id, false))?.isStaff);
  const access = (await readPremiumAccounts([user.id])).get(Number(user.id));
  return { staffAccess, subscription: access.subscription, referralDaysRemaining: access.referral.daysRemaining };
}

export async function readStudentPayments(userId) {
  const source = await getPremiumBillingSource();
  const orders = await readAccountOrders(source, [userId], { limit: 50 });
  return orders.map(({ id, planName, planCode, amount, currency, status, orderedAt, paidAt, receiptReference }) =>
    ({ id, planName: planName === planCode ? checkoutProductName(planCode) : planName, amount, currency, status, orderedAt, paidAt, receiptReference }));
}
