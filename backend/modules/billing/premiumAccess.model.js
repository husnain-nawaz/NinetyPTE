import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { calculatePremiumAccess } from '../../shared/referralRewards.js';
import { checkoutProductName } from '../../shared/checkoutProducts.js';

let ready;

export async function getPremiumBillingSource() {
  ready ??= ensureTables('billing', ['subscription_plans', 'user_subscriptions', 'payment_transactions',
    'billing_account_locks', 'payment_confirmations', 'referral_rewards']).catch((error) => {
    ready = undefined;
    throw error;
  });
  await ready;
  return getDataSource('billing');
}

export function readSubscriptionTerms(manager, userIds) {
  if (!userIds.length) return [];
  return manager.query(`SELECT s.id, s.user_id AS userId, s.plan_code AS planCode, COALESCE(p.name, s.plan_code) AS planName,
      s.status, s.starts_at AS startsAt, s.expires_at AS expiresAt, s.created_at AS createdAt,
      c.payment_id AS paymentId, c.amount AS amountPaid, c.currency, c.confirmed_at AS paidAt
    FROM user_subscriptions s LEFT JOIN subscription_plans p ON p.plan_code = s.plan_code
    LEFT JOIN payment_confirmations c ON c.subscription_id = s.id
    WHERE s.user_id IN (${userIds.map(() => '?').join(', ')}) ORDER BY s.starts_at DESC, s.id DESC`, userIds)
    .then((rows) => rows.map((term) => ({ ...term, planName: term.planName === term.planCode ? checkoutProductName(term.planCode) : term.planName })));
}

function readRewardRows(manager, userIds) {
  if (!userIds.length) return [];
  return manager.query(`SELECT r.user_id AS userId, r.payment_id AS paymentId, r.referred_user_id AS referredId,
      r.plan_code AS planCode, COALESCE(p.name, r.plan_code) AS planName, r.referral_code AS referralCode,
      r.days, r.awarded_at AS awardedAt, c.amount, c.currency, c.receipt_reference AS receiptReference,
      c.confirmed_by AS confirmedBy
    FROM referral_rewards r LEFT JOIN subscription_plans p ON p.plan_code = r.plan_code
    LEFT JOIN payment_confirmations c ON c.payment_id = r.payment_id
    WHERE r.user_id IN (${userIds.map(() => '?').join(', ')})`, userIds);
}

function byUser(rows) {
  const grouped = new Map();
  for (const row of rows) {
    const id = Number(row.userId);
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id).push(row);
  }
  return grouped;
}

export async function readPremiumAccounts(userIds, manager, now = Date.now()) {
  if (!userIds.length) return new Map();
  const db = manager ?? (await getPremiumBillingSource()).manager;
  // A transaction manager uses one connection, so read its two tables sequentially.
  const terms = byUser(await readSubscriptionTerms(db, userIds));
  const rewards = byUser(await readRewardRows(db, userIds));
  return new Map(userIds.map((id) => {
    const subscriptions = terms.get(Number(id)) ?? [];
    return [Number(id), { subscriptions, ...calculatePremiumAccess(subscriptions, rewards.get(Number(id)) ?? [], now) }];
  }));
}
