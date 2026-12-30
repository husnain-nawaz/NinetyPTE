import { accountKeyFromNumber } from '../../shared/accountNumber.js';
import { hasMockCatalogPermission } from '../../shared/dashboardPermissions.js';
import { withDashboardPermissions } from '../roles/roles.model.js';
import { readPremiumAccounts } from '../billing/premiumAccess.model.js';
import { lockDiscountAccount } from '../discounts/discountUsage.model.js';
import { saveLearningChange } from '../learning-data/learningDataReset.js';
import { getMockVoucherSource, readUsableMockVouchers, redeemMockVoucher } from '../vouchers/mockVouchers.model.js';

const required = () => Object.assign(new Error('A paid plan or an available mock test voucher is required.'), { statusCode: 403 });

export async function hasStaffMockAccess(user) {
  return hasMockCatalogPermission(await withDashboardPermissions(user), 'view');
}

async function hasSubscription(manager, userId) {
  return Boolean((await readPremiumAccounts([userId], manager)).get(Number(userId)).subscription);
}

async function readMockAccess(user, staffAccess) {
  if (staffAccess) return { staffAccess: true, subscription: false, credits: 0, unlockedCodes: [] };
  const source = await getMockVoucherSource();
  const subscription = await hasSubscription(source.manager, user.id);
  if (subscription) return { subscription, credits: 0, unlockedCodes: [] };
  const vouchers = await readUsableMockVouchers(source.manager, user.id);
  const unlockedCodes = [...new Set(vouchers.map(({ blueprint_code }) => blueprint_code).filter(Boolean))];
  return { subscription, credits: vouchers.filter(({ blueprint_code }) => !blueprint_code).length, unlockedCodes };
}

export async function getMockAccess(user) {
  return readMockAccess(user, await hasStaffMockAccess(user));
}

export async function assertOpenedMockAccess(user, code, staff = undefined) {
  const { staffAccess, subscription, unlockedCodes } = await readMockAccess(user, staff ?? await hasStaffMockAccess(user));
  if (!staffAccess && !subscription && !unlockedCodes.includes(code)) throw required();
}

export async function unlockCustomMock(user, code, startedAt) {
  // Resolve roles before acquiring the learning lock, which holds an auth-pool connection.
  const staffAccess = await hasStaffMockAccess(user);
  await saveLearningChange(user.id, startedAt, () => startWithAccess(user, code, () => {}, staffAccess));
  return readMockAccess(user, staffAccess);
}

export async function withMockStartAccess(user, code, startedAt, start) {
  const staffAccess = await hasStaffMockAccess(user);
  return saveLearningChange(user.id, startedAt, () => startWithAccess(user, code, start, staffAccess));
}

async function startWithAccess(user, code, start, staffAccess) {
  if (staffAccess) return start();
  const source = await getMockVoucherSource();
  return source.transaction('READ COMMITTED', async (manager) => {
    await lockDiscountAccount(manager, accountKeyFromNumber(user.accountNumber) ?? user.id);
    if (await hasSubscription(manager, user.id)) return start();
    const vouchers = await readUsableMockVouchers(manager, user.id, true);
    if (vouchers.some(({ blueprint_code }) => blueprint_code === code)) return start();
    const available = vouchers.find(({ blueprint_code }) => !blueprint_code);
    if (!available) throw required();
    await redeemMockVoucher(manager, user.id, available.id, code);
    return start();
  });
}
