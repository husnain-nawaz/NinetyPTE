import { getDataSource } from '../../config/database.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { getPremiumBillingSource, readPremiumAccounts } from '../billing/premiumAccess.model.js';
import { readAccountOrders } from '../payments/paymentHistory.model.js';

const PAGE_SIZE = 20;
const BATCH_SIZE = 40;
const placeholders = (values) => values.map(() => '?').join(', ');
const accountColumns = `id, name, email, phone, phone_code AS phoneCode, created_at AS signedUpAt, last_login_at AS lastLoginAt, auth_provider AS authProvider,
  referrer_user_id AS referrerId, signup_referral_code AS signupReferralCode`;

const byId = (rows) => new Map(rows.map((row) => [Number(row.id), row]));
const currentAccount = 'account_deleted_at IS NULL';
const textMatches = (account, search, code) => [String(account.id), account.name, account.email, code]
  .some((field) => field?.toLowerCase().includes(search));

async function dataSources() {
  const [auth, promo, billing] = await Promise.all([getDataSource('auth'), getDataSource('promo'), getPremiumBillingSource()]);
  return { auth, promo, billing };
}

const authRead = (auth, sql, values = []) => readWithSchemaRecovery(() => auth.query(sql, values), () => ensureTables('auth', ['users']));
const promoRead = (promo, sql, values = []) => readWithSchemaRecovery(() => promo.query(sql, values),
  () => ensureTables('promo', ['referral_profiles']));

function pageOf(items) {
  const page = items.slice(0, PAGE_SIZE);
  return { items: page, nextBeforeId: items.length > PAGE_SIZE ? page.at(-1).id : null };
}

function accountSummary(account, profile, access, invited = 0) {
  const { referral, subscription, paidSubscription, subscriptions, timeline } = access;
  return { ...account, referralCode: profile?.referralCode ?? null, totalInvited: Number(invited),
    converted: timeline.length, subscription, paidSubscription, latestPlan: subscriptions[0] ?? null, referral };
}

async function countInvitees(auth, userIds) {
  if (!userIds.length) return new Map();
  const rows = await authRead(auth, `SELECT referrer_user_id AS id, COUNT(*) AS total FROM users
    WHERE ${currentAccount} AND referrer_user_id IN (${placeholders(userIds)}) GROUP BY referrer_user_id`, userIds);
  return byId(rows);
}

export async function listReferralAccounts({ beforeId, search, accountId, status, conversion, plan }) {
  const { auth, promo } = await dataSources();
  const items = [];
  let cursor = beforeId || 4_294_967_296;
  while (items.length <= PAGE_SIZE) {
    const profiles = await promoRead(promo, `SELECT user_id AS id, referral_code AS referralCode FROM referral_profiles
      WHERE user_id < ? ${accountId ? 'AND user_id = ?' : ''} ORDER BY user_id DESC LIMIT ?`,
    [cursor, ...(accountId ? [accountId] : []), BATCH_SIZE]);
    if (!profiles.length) break;
    const ids = profiles.map(({ id }) => id);
    const accounts = byId(await authRead(auth, `SELECT ${accountColumns} FROM users
      WHERE ${currentAccount} AND id IN (${placeholders(ids)})`, ids));
    const matches = profiles.filter((profile) => {
      const account = accounts.get(Number(profile.id));
      return account && (!search || accountId || textMatches(account, search, profile.referralCode));
    });
    const matchedIds = matches.map(({ id }) => id);
    const [access, counts] = await Promise.all([readPremiumAccounts(matchedIds), countInvitees(auth, matchedIds)]);
    for (const profile of matches) {
      const id = Number(profile.id);
      const member = access.get(id);
      if ((status && member.referral.status !== status) || (conversion === 'converted' && !member.timeline.length) ||
          (conversion === 'unconverted' && member.timeline.length) || (plan && !member.timeline.some((award) => award.planCode === plan))) continue;
      items.push(accountSummary(accounts.get(id), profile, member, counts.get(id)?.total));
    }
    if (profiles.length < BATCH_SIZE) break;
    cursor = profiles.at(-1).id;
  }
  return pageOf(items);
}

export async function readReferralTotals() {
  const { auth, promo, billing } = await dataSources();
  const [[profiles], [invites], [rewards]] = await Promise.all([
    promoRead(promo, 'SELECT COUNT(*) AS total FROM referral_profiles'),
    authRead(auth, `SELECT COUNT(*) AS total FROM users WHERE ${currentAccount} AND referrer_user_id IS NOT NULL`),
    billing.query('SELECT COUNT(*) AS conversions, COALESCE(SUM(days), 0) AS days FROM referral_rewards'),
  ]);
  return { profiles: Number(profiles.total), invited: Number(invites.total), converted: Number(rewards.conversions), days: Number(rewards.days) };
}

export async function readReferralAccount(id) {
  const { auth, promo } = await dataSources();
  const [account] = await authRead(auth, `SELECT ${accountColumns} FROM users WHERE ${currentAccount} AND id = ?`, [id]);
  if (!account) return null;
  const [[profile], access, counts, upstream] = await Promise.all([
    promoRead(promo, 'SELECT referral_code AS referralCode FROM referral_profiles WHERE user_id = ?', [id]),
    readPremiumAccounts([id]), countInvitees(auth, [id]),
    account.referrerId ? authRead(auth, `SELECT id, name, email FROM users WHERE ${currentAccount} AND id = ?`, [account.referrerId]) : [],
  ]);
  const member = access.get(Number(id));
  return { ...accountSummary(account, profile, member, counts.get(Number(id))?.total), referredBy: upstream[0] ?? null,
    subscriptions: member.subscriptions };
}

export async function listReferralPayments(id, { beforeId }) {
  const { auth, billing } = await dataSources();
  if (!(await authRead(auth, `SELECT id FROM users WHERE ${currentAccount} AND id = ?`, [id])).length) return null;
  return pageOf(await readAccountOrders(billing, [id], { beforeId, limit: PAGE_SIZE + 1 }));
}

export async function listReferralInvitees(id, { beforeId, search, conversion, plan }) {
  const { auth, billing } = await dataSources();
  if (!(await authRead(auth, `SELECT id FROM users WHERE ${currentAccount} AND id = ?`, [id])).length) return null;
  const owner = (await readPremiumAccounts([id])).get(Number(id));
  const awards = new Map(owner.timeline.map((award) => [Number(award.referredId), award]));
  const matches = [];
  let cursor = beforeId || 4_294_967_296;
  while (matches.length <= PAGE_SIZE) {
    const rows = await authRead(auth, `SELECT ${accountColumns} FROM users WHERE ${currentAccount}
      AND referrer_user_id = ? AND id < ? ORDER BY id DESC LIMIT ?`, [id, cursor, BATCH_SIZE]);
    if (!rows.length) break;
    const accounts = rows.filter((account) => !search || textMatches(account, search, account.signupReferralCode));
    const ids = accounts.map((account) => account.id);
    const payments = await readAccountOrders(billing, ids, { paidOnly: true });
    const paymentsByUser = new Map();
    for (const payment of payments) {
      const userId = Number(payment.userId);
      if (!paymentsByUser.has(userId)) paymentsByUser.set(userId, []);
      paymentsByUser.get(userId).push(payment);
    }
    for (const account of accounts) {
      const orders = paymentsByUser.get(Number(account.id)) ?? [];
      const award = awards.get(Number(account.id)) ?? null;
      const converted = Boolean(orders.length || award);
      if ((conversion === 'converted' && !converted) || (conversion === 'unconverted' && converted) ||
          (plan && !orders.some(({ planCode }) => planCode === plan) && award?.planCode !== plan)) continue;
      matches.push({ ...account, converted, paidOrders: orders.length, latestPayment: orders[0] ?? null, award });
    }
    if (rows.length < BATCH_SIZE) break;
    cursor = rows.at(-1).id;
  }
  const result = pageOf(matches);
  const access = await readPremiumAccounts(result.items.map(({ id: inviteeId }) => inviteeId));
  return { ...result, items: result.items.map((item) => ({ ...item, subscription: access.get(Number(item.id)).subscription })) };
}

export async function listReferralRewards(id, { beforeId }) {
  const { auth } = await dataSources();
  if (!(await authRead(auth, `SELECT id FROM users WHERE ${currentAccount} AND id = ?`, [id])).length) return null;
  const member = (await readPremiumAccounts([id])).get(Number(id));
  const rows = member.timeline.filter(({ paymentId }) => !beforeId || paymentId < beforeId)
    .sort((a, b) => b.paymentId - a.paymentId).slice(0, PAGE_SIZE + 1);
  const ids = [...new Set(rows.map(({ referredId }) => referredId).filter(Boolean))];
  const contacts = ids.length ? byId(await authRead(auth, `SELECT id, name, email FROM users
    WHERE ${currentAccount} AND id IN (${placeholders(ids)})`, ids)) : new Map();
  return pageOf(rows.map((row) => ({ ...row, id: row.paymentId, invitee: contacts.get(Number(row.referredId)) ?? null })));
}
