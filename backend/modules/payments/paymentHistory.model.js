import { REFERRAL_PLAN_DAYS } from '../../shared/referralRewards.js';

const planCodes = Object.keys(REFERRAL_PLAN_DAYS);
const placeholders = (values) => values.map(() => '?').join(', ');

export function readAccountOrders(billing, userIds, { paidOnly = false, beforeId, limit } = {}) {
  if (!userIds.length) return [];
  const ids = placeholders(userIds);
  const filters = paidOnly ? `WHERE status = 'paid' AND amount > 0 AND planCode IN (${placeholders(planCodes)})` : 'WHERE 1 = 1';
  return billing.query(`SELECT orders.*, COALESCE(p.name, orders.planCode) AS planName FROM (
    SELECT t.id, t.user_id AS userId, t.plan_code AS planCode, t.amount, t.currency, t.status,
      t.created_at AS orderedAt, COALESCE(c.confirmed_at, IF(t.status IN ('paid', 'refunded'), t.created_at, NULL)) AS paidAt,
      COALESCE(c.receipt_reference, t.provider_ref) AS receiptReference, c.confirmed_by AS confirmedBy,
      c.subscription_id AS subscriptionId, t.trashed_at AS archivedAt, t.provider
    FROM payment_transactions t LEFT JOIN payment_confirmations c ON c.payment_id = t.id WHERE t.user_id IN (${ids})
    UNION ALL
    SELECT c.payment_id, c.user_id, c.plan_code, c.amount, c.currency, 'paid', c.confirmed_at, c.confirmed_at,
      c.receipt_reference, c.confirmed_by, c.subscription_id, NULL, 'local'
    FROM payment_confirmations c WHERE c.user_id IN (${ids})
      AND NOT EXISTS (SELECT 1 FROM payment_transactions t WHERE t.id = c.payment_id)
    ) orders LEFT JOIN subscription_plans p ON p.plan_code = orders.planCode
    ${filters} ${beforeId ? 'AND orders.id < ?' : ''} ORDER BY orders.id DESC ${limit ? 'LIMIT ?' : ''}`,
  [...userIds, ...userIds, ...(paidOnly ? planCodes : []), ...(beforeId ? [beforeId] : []), ...(limit ? [limit] : [])]);
}
