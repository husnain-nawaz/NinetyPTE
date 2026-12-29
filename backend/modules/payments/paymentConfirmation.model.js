import { getDataSource } from '../../config/database.js';
import { readWithSchemaRecovery, ensureTables } from '../../database/schema.js';
import { DAY_MS, REFERRAL_PLAN_DAYS, nextSubscriptionStart } from '../../shared/referralRewards.js';
import { CHECKOUT_PRICES_PKR } from '../../shared/subscriptionCheckout.js';
import { getPremiumBillingSource, readSubscriptionTerms } from '../billing/premiumAccess.model.js';

const eligiblePlans = Object.keys(REFERRAL_PLAN_DAYS);
const error = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

function cents(value) {
  const amount = String(value ?? '').trim();
  return /^\d{1,8}(?:\.\d{1,2})?$/.test(amount) ? Math.round(Number(amount) * 100) : NaN;
}

async function readBuyer(userId) {
  const auth = await getDataSource('auth');
  const [buyer] = await readWithSchemaRecovery(() => auth.query(`SELECT u.id, u.signup_referral_code AS referralCode,
    ref.id AS referrerId FROM users u LEFT JOIN users ref ON ref.id = u.referrer_user_id
      AND ref.account_deleted_at IS NULL AND ref.id <> u.id
    WHERE u.id = ? AND u.account_deleted_at IS NULL`, [userId]), () => ensureTables('auth', ['users']));
  return buyer;
}

export async function confirmPaymentOrder(id, actorId, { receiptReference, amountReceived } = {}) {
  const source = await getPremiumBillingSource();
  const snapshot = await source.getRepository('payment_transactions').findOneBy({ id });
  if (!snapshot || snapshot.trashed_at) throw error('Order not found.', 404);
  const buyer = await readBuyer(snapshot.user_id);
  if (!buyer) throw error('The customer account is unavailable.', 409);

  try {
    return await source.transaction('READ COMMITTED', async (manager) => {
      const payments = manager.getRepository('payment_transactions');
      const confirmations = manager.getRepository('payment_confirmations');
      const rewards = manager.getRepository('referral_rewards');
      // Serialize confirmations for the buyer even when they have no previous subscription.
      await manager.query('INSERT INTO billing_account_locks (user_id) VALUES (?) ON DUPLICATE KEY UPDATE user_id = user_id', [buyer.id]);
      const payment = await payments.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!payment || payment.trashed_at || payment.user_id !== snapshot.user_id) throw error('Order not found.', 404);
      const existing = await confirmations.findOneBy({ payment_id: id });
      if (existing && payment.status === 'paid') {
        const reward = await rewards.findOneBy({ payment_id: id });
        return { paymentId: id, status: 'paid', subscriptionId: existing.subscription_id, rewardDays: reward?.days ?? 0, alreadyConfirmed: true };
      }
      if (payment.status !== 'pending' || payment.provider !== 'local' || !Object.hasOwn(CHECKOUT_PRICES_PKR, payment.plan_code)) {
        throw error('Only pending local checkout orders can be confirmed here.', 409);
      }
      const amount = cents(payment.amount);
      if (!Number.isFinite(amount) || cents(amountReceived) !== amount) throw error('Enter the exact order amount received.');
      const receipt = typeof receiptReference === 'string' ? receiptReference.trim().replace(/\s+/g, ' ').toUpperCase() : '';
      if (amount > 0 && !/^[A-Z0-9][A-Z0-9 ./_-]{2,119}$/.test(receipt)) throw error('Enter a valid payment receipt reference.');

      const now = Date.now();
      let subscriptionId = null;
      let rewardDays = 0;
      const planCode = payment.plan_code;
      if (Object.hasOwn(REFERRAL_PLAN_DAYS, planCode)) {
        const plan = await manager.getRepository('subscription_plans').findOneBy({ plan_code: planCode });
        if (!plan || !plan.duration_days) throw error('The subscription plan is unavailable.', 409);
        const duration = plan.duration_days * DAY_MS;
        // MySQL rounds whole-second DATETIME columns. Round down before writing a term that starts immediately.
        const start = nextSubscriptionStart(await readSubscriptionTerms(manager, [buyer.id]), Math.floor(now / 1000) * 1000, duration);
        const term = await manager.getRepository('user_subscriptions').insert({ user_id: buyer.id, plan_code: planCode,
          status: 'active', starts_at: new Date(start), expires_at: new Date(start + duration) });
        subscriptionId = term.identifiers[0].id;

        if (amount > 0 && buyer.referrerId && buyer.referralCode && !await rewards.existsBy({ referred_user_id: buyer.id })) {
          const [prior] = await manager.query(`SELECT id FROM payment_transactions WHERE user_id = ? AND id <> ?
            AND status IN ('paid', 'refunded') AND amount > 0 AND plan_code IN (${eligiblePlans.map(() => '?').join(', ')}) LIMIT 1`,
          [buyer.id, id, ...eligiblePlans]);
          if (!prior) {
            rewardDays = REFERRAL_PLAN_DAYS[planCode];
            await rewards.insert({ payment_id: id, user_id: buyer.referrerId, referred_user_id: buyer.id,
              referral_code: buyer.referralCode, plan_code: planCode, days: rewardDays, awarded_at: new Date(now) });
          }
        }
      }

      await confirmations.insert({ payment_id: id, user_id: buyer.id, subscription_id: subscriptionId,
        plan_code: planCode, amount: payment.amount, currency: payment.currency, receipt_reference: amount > 0 ? receipt : null,
        confirmed_by: actorId, confirmed_at: new Date(now) });
      await payments.update(id, { status: 'paid', ...(amount > 0 && { provider_ref: receipt }) });
      return { paymentId: id, status: 'paid', subscriptionId, rewardDays, alreadyConfirmed: false };
    });
  } catch (failure) {
    if ((failure.driverError?.code ?? failure.code) === 'ER_DUP_ENTRY') throw error('This payment receipt was already used.', 409);
    throw failure;
  }
}
