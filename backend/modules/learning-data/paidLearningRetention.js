import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { LEARNING_RETENTION_MONTHS } from '../../shared/learningRetention.js';
import { CHECKOUT_PRICES_PKR } from '../../shared/subscriptionCheckout.js';

let ready;

async function billingSource() {
  ready ??= ensureTables('billing', ['subscription_plans', 'user_subscriptions']).catch(error => { ready = null; throw error; });
  await ready;
  return getDataSource('billing');
}

const retentionDate = `DATE_ADD(DATE_ADD(DATE(expires_at), INTERVAL 1 DAY), INTERVAL ${LEARNING_RETENTION_MONTHS} MONTH)`;
const standardPaidPlans = Object.keys(CHECKOUT_PRICES_PKR).filter(code => code.startsWith('plan_') && CHECKOUT_PRICES_PKR[code] > 0);
const paidPlan = `(s.plan_code IN (${standardPaidPlans.map(() => '?').join(', ')}) OR EXISTS (
  SELECT 1 FROM subscription_plans p WHERE p.plan_code = s.plan_code AND (p.price_pkr > 0 OR p.price_usd > 0)
))`;
const currentPaidRetention = `s.status IN ('active', 'expired') AND ${retentionDate} > UTC_TIMESTAMP() AND ${paidPlan}`;

export async function getPaidLearningRetention(userId) {
  const source = await billingSource();
  const [row] = await source.query(`SELECT MAX(${retentionDate}) AS retainUntil FROM user_subscriptions s
    WHERE user_id = ? AND status IN ('active', 'expired') AND ${paidPlan}`, [userId, ...standardPaidPlans]);
  return row?.retainUntil ? new Date(row.retainUntil).toISOString() : null;
}

export async function findPaidRecoveryCandidates(resets) {
  const source = await billingSource();
  const byUser = new Map(resets.map(reset => [reset.userId, reset]));
  const earliest = Math.min(...resets.map(reset => +reset.requestedAt)) / 1000;
  const rows = await source.query(`SELECT s.user_id AS userId, UNIX_TIMESTAMP(s.created_at) AS purchasedAt
    FROM user_subscriptions s WHERE s.user_id IN (${resets.map(() => '?').join(', ')})
      AND UNIX_TIMESTAMP(s.created_at) > ? AND ${currentPaidRetention}`, [...byUser.keys(), earliest, ...standardPaidPlans]);
  const eligible = new Set(rows.filter(({ userId, purchasedAt }) => {
    const reset = byUser.get(userId);
    const time = Number(purchasedAt);
    return time > +reset.requestedAt / 1000 && time < +reset.purgeAt / 1000;
  }).map(({ userId }) => userId));
  return resets.filter(({ userId }) => eligible.has(userId));
}

export async function withPaidRecoveryPurchase(reset, consume) {
  const source = await billingSource();
  // Serialize the decision to start purging with writes of a qualifying subscription term.
  return source.transaction('REPEATABLE READ', async manager => {
    const [purchase] = await manager.query(`SELECT s.id FROM user_subscriptions s FORCE INDEX (idx_sub_user)
      WHERE s.user_id = ? AND UNIX_TIMESTAMP(s.created_at) > ? AND UNIX_TIMESTAMP(s.created_at) < ?
        AND ${currentPaidRetention}
      ORDER BY s.created_at DESC, s.id DESC LIMIT 1 LOCK IN SHARE MODE`,
    [reset.user_id, +reset.requested_at / 1000, +reset.purge_at / 1000, ...standardPaidPlans]);
    return consume(purchase?.id ?? null);
  });
}

export async function withPaidLearningRetention(userIds, consume) {
  const source = await billingSource();
  // Keep the subscription ranges locked until this bounded batch is processed.
  // A paid term recorded before the lock protects these rows. A later term never recreates purged rows.
  return source.transaction('REPEATABLE READ', async manager => {
    const rows = await manager.query(`SELECT user_id AS userId, status, ${retentionDate} AS retainUntil,
      ${retentionDate} > UTC_TIMESTAMP() AS protected, ${paidPlan} AS paidPlan
      FROM user_subscriptions s FORCE INDEX (idx_sub_user)
      WHERE user_id IN (${userIds.map(() => '?').join(', ')}) LOCK IN SHARE MODE`, [...standardPaidPlans, ...userIds]);
    const holds = new Map();
    for (const row of rows) {
      if (!Number(row.paidPlan) || !Number(row.protected) || !['active', 'expired'].includes(row.status)) continue;
      const userId = Number(row.userId);
      if (!holds.has(userId) || row.retainUntil > holds.get(userId)) holds.set(userId, row.retainUntil);
    }
    return consume(holds);
  });
}
