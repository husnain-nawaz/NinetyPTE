import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { hasMockCatalogPermission } from '../../shared/dashboardPermissions.js';
import { withDashboardPermissions } from '../roles/roles.model.js';

const packSizes = { 'mock-1': 1, 'mock-3': 3, 'mock-5': 5 };
let billingReady;

async function billingSource() {
  billingReady ??= ensureTables('billing', ['mock_pack_unlocks']).catch((error) => {
    billingReady = undefined;
    throw error;
  });
  await billingReady;
  return getDataSource('billing');
}

async function readAccess(manager, userId, lockPacks = false) {
  const now = new Date();
  const subscription = await manager.getRepository('user_subscriptions').createQueryBuilder('s')
    .where("s.user_id = :userId AND s.status = 'active' AND s.starts_at <= :now AND s.expires_at > :now", { userId, now }).getExists();
  if (subscription) return { subscription, credits: 0, unlockedCodes: [] };

  const payments = manager.getRepository('payment_transactions').createQueryBuilder('p')
    .where("p.user_id = :userId AND p.status = 'paid' AND p.trashed_at IS NULL AND p.plan_code IN (:...packs)", { userId, packs: Object.keys(packSizes) })
    .orderBy('p.id', 'ASC').select('p.plan_code', 'planCode');
  if (lockPacks) payments.setLock('pessimistic_write');
  const purchased = (await payments.getRawMany()).reduce((total, { planCode }) => total + packSizes[planCode], 0);
  if (!purchased) return { subscription, credits: 0, unlockedCodes: [] };

  const unlocks = manager.getRepository('mock_pack_unlocks').createQueryBuilder('u')
    .where('u.user_id = :userId', { userId }).orderBy('u.id', 'ASC').select('u.blueprint_code', 'code');
  // Locking reads see the latest unlocks after waiting on another start by this account.
  if (lockPacks) unlocks.setLock('pessimistic_write');
  const unlockedCodes = (await unlocks.getRawMany()).slice(0, purchased).map(({ code }) => code);
  return { subscription, credits: purchased - unlockedCodes.length, unlockedCodes };
}

const required = () => Object.assign(new Error('A paid plan or an available mock pack credit is required.'), { statusCode: 403 });

async function hasStaffMockAccess(user) {
  return hasMockCatalogPermission(await withDashboardPermissions(user), 'view');
}

export async function getMockAccess(user) {
  if (await hasStaffMockAccess(user)) return { staffAccess: true, subscription: false, credits: 0, unlockedCodes: [] };
  const source = await billingSource();
  return readAccess(source.manager, user.id);
}

export async function assertOpenedMockAccess(user, code) {
  const { staffAccess, subscription, unlockedCodes } = await getMockAccess(user);
  if (!staffAccess && !subscription && !unlockedCodes.includes(code)) throw required();
}

export async function withMockStartAccess(user, code, start) {
  if (await hasStaffMockAccess(user)) return start();
  const userId = user.id;
  const source = await billingSource();
  return source.transaction(async (manager) => {
    const { subscription, credits, unlockedCodes } = await readAccess(manager, userId, true);
    if (subscription || unlockedCodes.includes(code)) return start();
    if (!credits) throw required();
    await manager.getRepository('mock_pack_unlocks').insert({ user_id: userId, blueprint_code: code });
    return start();
  });
}
