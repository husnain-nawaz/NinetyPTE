import { randomUUID } from 'node:crypto';
import { IsNull } from 'typeorm';
import { ensureTables } from '../../database/schema.js';
import { accountKeyFromNumber } from '../../shared/accountNumber.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { MOCK_PACK_SIZES } from '../../shared/subscriptionCheckout.js';
import { findActiveAccountIdByNumber } from '../auth/accountNumbers.model.js';
import { getPremiumBillingSource } from '../billing/premiumAccess.model.js';
import { lockDiscountAccount } from '../discounts/discountUsage.model.js';
import { ensureVoucherNotifications, notifyVoucherOwner } from './voucherNotifications.model.js';
import { voucherAccounts, voucherError, voucherPage, voucherText } from './voucherRecords.js';

let ready;
const repository = (manager) => manager.getRepository('mock_vouchers');
const activePayment = "p.status = 'paid' AND p.trashed_at IS NULL AND p.user_id = v.user_id";
const voucherStatus = `CASE WHEN v.revoked_at IS NOT NULL THEN 'revoked'
  WHEN v.payment_id IS NOT NULL AND (p.id IS NULL OR NOT (${activePayment})) THEN 'inactive'
  WHEN v.blueprint_code IS NOT NULL THEN 'used' ELSE 'available' END`;

async function prepareMockVouchers() {
  const source = await getPremiumBillingSource();
  await ensureTables('billing', ['mock_vouchers', 'mock_pack_unlocks']);
  // The old pack system used payment order and unlock order to determine access.
  // Keep that association and fill each historical payment slot only once.
  await source.query(`INSERT INTO mock_vouchers (user_id, code, plan_code, payment_id, slot, blueprint_code, created_at)
    SELECT pack.user_id, CONCAT('MT-', UUID()), pack.plan_code, pack.payment_id, pack.slot, legacy.blueprint_code, pack.allocated_at
    FROM (
      SELECT p.user_id, p.plan_code, p.id AS payment_id, s.slot, p.trashed_at,
        COALESCE(c.confirmed_at, p.created_at) AS allocated_at,
        ROW_NUMBER() OVER (PARTITION BY p.user_id ORDER BY p.trashed_at IS NOT NULL, p.id, s.slot) AS position
      FROM payment_transactions p LEFT JOIN payment_confirmations c ON c.payment_id = p.id
      JOIN (SELECT 1 AS slot UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5) s
        ON s.slot <= CASE p.plan_code WHEN 'mock-1' THEN 1 WHEN 'mock-3' THEN 3 WHEN 'mock-5' THEN 5 END
      WHERE p.status = 'paid' AND p.plan_code IN (?, ?, ?)
    ) pack LEFT JOIN (
      SELECT u.user_id, u.blueprint_code, ROW_NUMBER() OVER (PARTITION BY u.user_id ORDER BY u.id) AS position
      FROM mock_pack_unlocks u
    ) legacy ON legacy.user_id = pack.user_id AND legacy.position = pack.position AND pack.trashed_at IS NULL
    WHERE NOT EXISTS (SELECT 1 FROM mock_vouchers existing WHERE existing.payment_id = pack.payment_id AND existing.slot = pack.slot)
    ON DUPLICATE KEY UPDATE id = mock_vouchers.id`, Object.keys(MOCK_PACK_SIZES));
  return source;
}

export function getMockVoucherSource() {
  ready ??= prepareMockVouchers().catch((error) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

export async function allocateMockVouchers(manager, { userId, planCode, paymentId = null, grantKey = null, actorId, note = null }) {
  const count = MOCK_PACK_SIZES[planCode];
  await repository(manager).insert(Array.from({ length: count }, (_, index) => ({
    user_id: userId, code: `MT-${randomUUID()}`, plan_code: planCode, payment_id: paymentId,
    slot: index + 1, grant_key: grantKey, allocated_by: actorId, staff_note: note,
  })));
  await notifyVoucherOwner(manager, userId, 'mock', `${count} mock test voucher${count === 1 ? '' : 's'} ready`,
    'Open My Vouchers to see your allocation. Starting a new eligible mock test uses one voucher from your account.');
  return count;
}

export async function grantMockVoucherPack(actorId, { accountNumber, planCode, staffNote, grantKey }) {
  if (!Object.hasOwn(MOCK_PACK_SIZES, planCode)) throw voucherError('Choose a mock test pack.');
  if (typeof grantKey !== 'string' || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(grantKey)) {
    throw voucherError('Invalid allocation reference.');
  }
  const note = voucherText(staffNote, 500, 'an allocation reason');
  if (!note) throw voucherError('Enter the reason for the manual allocation.');
  const userId = await findActiveAccountIdByNumber(accountNumber);
  if (!userId) throw voucherError('Enter the number of an active account.');
  await ensureVoucherNotifications();
  const source = await getMockVoucherSource();
  return source.transaction('READ COMMITTED', async (manager) => {
    await lockDiscountAccount(manager, accountKeyFromNumber(accountNumber));
    const existing = await repository(manager).findOneBy({ grant_key: grantKey, slot: 1 });
    if (existing) {
      if (existing.user_id !== userId || existing.plan_code !== planCode || existing.staff_note !== note || existing.allocated_by !== actorId) {
        throw voucherError('Start a new allocation for this selection.', 409);
      }
      return { userId, count: MOCK_PACK_SIZES[planCode], alreadyAllocated: true };
    }
    const count = await allocateMockVouchers(manager, { userId, planCode, actorId, grantKey, note });
    return { userId, count };
  });
}

export function readUsableMockVouchers(manager, userId, lock = false) {
  const builder = repository(manager).createQueryBuilder('v')
    .leftJoin('payment_transactions', 'p', 'p.id = v.payment_id')
    .where('v.user_id = :userId AND v.revoked_at IS NULL', { userId })
    .andWhere(`(v.payment_id IS NULL OR (${activePayment}))`).orderBy('v.id', 'ASC');
  if (lock) builder.setLock('pessimistic_write');
  return builder.getMany();
}

export async function redeemMockVoucher(manager, userId, id, blueprintCode) {
  const result = await repository(manager).update({ id, user_id: userId, revoked_at: IsNull(), blueprint_code: IsNull() }, {
    blueprint_code: blueprintCode, redeemed_at: new Date(),
  });
  if (!result.affected) throw voucherError('This mock test voucher is no longer available.', 409);
}

export async function revokeMockVoucher(id) {
  const source = await getMockVoucherSource();
  const result = await repository(source).update({ id, revoked_at: IsNull(), blueprint_code: IsNull() }, { revoked_at: new Date() });
  if (!result.affected) throw voucherError('This voucher is used, revoked, or unavailable.', 409);
}

function mockVoucherRecords(source) {
  return repository(source).createQueryBuilder('v')
    .leftJoin('payment_transactions', 'p', 'p.id = v.payment_id')
    .leftJoin('payment_confirmations', 'c', 'c.payment_id = v.payment_id')
    .select(['v.id AS id', 'v.code AS code', 'v.plan_code AS planCode', 'v.slot AS slot', 'v.user_id AS userId',
      'v.payment_id AS paymentId', 'v.allocated_by AS allocatedBy', 'v.staff_note AS staffNote', 'v.blueprint_code AS blueprintCode',
      'v.created_at AS allocatedAt', 'v.redeemed_at AS redeemedAt', 'v.revoked_at AS revokedAt', 'p.status AS paymentStatus',
      'p.amount AS amount', 'p.currency AS currency', 'c.confirmed_at AS paidAt', 'COALESCE(c.receipt_reference, p.provider_ref) AS receiptReference'])
    .addSelect(voucherStatus, 'status').orderBy('v.id', 'DESC');
}

export async function listMockVoucherRecords(query) {
  const builder = mockVoucherRecords(await getMockVoucherSource());
  if (['available', 'used', 'revoked', 'inactive'].includes(query.status)) builder.andWhere(`(${voucherStatus}) = :status`, { status: query.status });
  const search = typeof query.search === 'string' ? query.search.trim().slice(0, 80) : '';
  if (search) {
    const accountId = await findActiveAccountIdByNumber(search);
    const number = readCommerceRecordId(search.replace(/^#/, ''));
    builder.andWhere('(v.code = :search OR v.user_id = :accountId OR v.id = :number OR v.payment_id = :number)', { search, accountId, number });
  }
  const page = await voucherPage(builder, query);
  const accounts = await voucherAccounts(page.items.flatMap((item) => [item.userId, item.allocatedBy]));
  return { ...page, items: page.items.map((item) => ({ ...item, customer: accounts.get(item.userId), actor: accounts.get(item.allocatedBy) })) };
}

export async function listStudentMockVouchers(userId, query) {
  const builder = mockVoucherRecords(await getMockVoucherSource()).where('v.user_id = :userId', { userId })
    .select(['v.id AS id', 'v.code AS code', 'v.plan_code AS planCode', 'v.blueprint_code AS blueprintCode', 'v.created_at AS allocatedAt',
      'v.redeemed_at AS redeemedAt', 'v.payment_id AS paymentId']).addSelect(voucherStatus, 'status');
  return voucherPage(builder, query);
}
