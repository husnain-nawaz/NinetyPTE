import { IsNull } from 'typeorm';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { MAX_COMMERCE_INTEGER, readCommerceRecordId } from '../../shared/commerceRecords.js';
import { findUserById } from '../auth/auth.model.js';
import { findActiveAccountIdByNumber } from '../auth/accountNumbers.model.js';
import { getPremiumBillingSource } from '../billing/premiumAccess.model.js';
import { EXAM_VOUCHER_TYPES, PEARSON_VOUCHER_PRODUCTS, PEARSON_VOUCHER_SAVINGS } from './voucherTypes.js';
import { ensureVoucherNotifications, notifyVoucherOwner } from './voucherNotifications.model.js';
import { voucherAccounts, voucherError, voucherPage, voucherText } from './voucherRecords.js';

const voucherCountries = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const pakistanDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', dateStyle: 'short' });
const ordersRepo = (manager) => manager.getRepository('exam_voucher_orders');
const stockRepo = (manager) => manager.getRepository('exam_voucher_stock');
let ready;

export function ensurePearsonVoucherTables() {
  ready ??= Promise.all([
    ensureTables('billing', ['exam_voucher_orders', 'exam_voucher_stock']), ensureVoucherNotifications(),
  ]).catch((error) => { ready = undefined; throw error; });
  return ready;
}

function readVoucherFields({ examType, countryCode, voucherCode, expiresOn }) {
  const country = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : '';
  const code = voucherText(voucherCode, 80, 'a voucher code');
  if (code && /\s/.test(code)) throw voucherError('Enter the supplied voucher code without spaces.');
  const expires = expiresOn || null;
  const date = typeof expires === 'string' ? new Date(`${expires}T00:00:00Z`) : null;
  if (expires && (!/^\d{4}-\d{2}-\d{2}$/.test(expires) || !date || !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() < 1000 || date.toISOString().slice(0, 10) !== expires)) {
    throw voucherError('Enter a valid voucher expiry date.');
  }
  return { exam_type: examType, country_code: country, code, expires_on: expires };
}

function validateExam(fields, current) {
  if (!EXAM_VOUCHER_TYPES.includes(fields.exam_type) && fields.exam_type !== current?.exam_type) throw voucherError('Choose a PTE exam type.');
  const country = fields.country_code;
  if ((!/^[A-Z]{2}$/.test(country) || country === 'ZZ' || !voucherCountries.of(country)) && country !== current?.country_code) {
    throw voucherError('Choose a valid country.');
  }
}

function requireValidExpiry(date) {
  if (date && date < pakistanDate.format(new Date())) throw voucherError('This voucher has expired.', 409);
}

function translateSaveError(error) {
  const code = error.driverError?.code || error.code;
  if (code === 'ER_DUP_ENTRY') throw voucherError('This voucher code is already in inventory or has been issued.', 409);
  if (['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(code)) throw voucherError('Another voucher is being saved. Refresh and try again.', 409);
  throw error;
}

async function insertStock(manager, fields) {
  if (await ordersRepo(manager).existsBy({ voucher_code: fields.code })) throw voucherError('This voucher code has already been issued.', 409);
  const result = await stockRepo(manager).insert(fields);
  return result.identifiers[0].id;
}

export async function createPearsonStock(payload, actorId) {
  const fields = readVoucherFields(payload);
  validateExam(fields);
  if (!fields.code) throw voucherError('Enter the supplier-issued voucher code.');
  requireValidExpiry(fields.expires_on);
  const supplierReference = voucherText(payload.supplierReference, 120, 'a supplier reference');
  await ensurePearsonVoucherTables();
  const source = await getDataSource('billing');
  return source.transaction((manager) => insertStock(manager, { ...fields, supplier_reference: supplierReference, created_by: actorId }))
    .then((id) => ({ id })).catch(translateSaveError);
}

export async function createPaidPearsonRequest(manager, payment) {
  const exam = PEARSON_VOUCHER_PRODUCTS[payment.plan_code];
  const result = await ordersRepo(manager).insert({ user_id: payment.user_id, payment_id: payment.id,
    exam_type: exam, country_code: 'PK', discount_pkr: PEARSON_VOUCHER_SAVINGS });
  const id = result.identifiers[0].id;
  await notifyVoucherOwner(manager, payment.user_id, 'pearson', `${exam} voucher payment confirmed`,
    `Your Pearson voucher request #${id} is awaiting issue. Track its status in My Vouchers.`);
  return id;
}

export async function saveExamVoucherOrder(payload, id, actorId) {
  const { userId, accountNumber, discountPkr, stockId, status } = payload;
  const { code, expires_on, ...exam } = readVoucherFields(payload);
  const inventoryId = stockId == null || stockId === '' ? null : readCommerceRecordId(stockId);
  if ((stockId && !inventoryId) || (code && inventoryId)) throw voucherError('Choose one inventory voucher or enter a supplied code.');
  const staffNote = voucherText(payload.staffNote, 500, 'a staff note');
  let ownerId = null;
  if (id === null) {
    if (!code && !inventoryId) throw voucherError('Choose an inventory voucher or enter the supplied code.');
    ownerId = accountNumber === undefined ? readCommerceRecordId(userId) : await findActiveAccountIdByNumber(accountNumber);
    if (!ownerId || !await findUserById(ownerId)) throw voucherError('Enter the number of an active account.');
  }

  await ensurePearsonVoucherTables();
  const source = await getPremiumBillingSource();
  return source.transaction('READ COMMITTED', async (manager) => {
    const orders = ordersRepo(manager);
    const stock = stockRepo(manager);
    const current = id === null ? null : await orders.findOne({ where: { id, trashed_at: IsNull() }, lock: { mode: 'pessimistic_write' } });
    if (id !== null && !current) throw voucherError('Voucher order not found.', 404);
    const issuing = Boolean(code || inventoryId);
    if (issuing && current && (current.status !== 'pending' || current.voucher_code)) throw voucherError('Only a pending request can be issued.', 409);
    if (issuing && status && status !== 'pending') throw voucherError('Issue the voucher before changing its status.');
    if (!issuing && status && status !== current?.status &&
      !((current?.status === 'issued' && status === 'used') || (current?.status === 'pending' && status === 'cancelled'))) {
      throw voucherError('This voucher status change is unavailable.', 409);
    }
    validateExam(exam, current);
    const fixed = current && (current.payment_id || current.voucher_code);
    const savings = fixed ? current.discount_pkr : discountPkr;
    if (!Number.isInteger(savings) || savings < 0 || savings > MAX_COMMERCE_INTEGER) throw voucherError('Enter a whole PKR discount amount of zero or more.');
    if (fixed && (exam.exam_type !== current.exam_type || exam.country_code !== current.country_code)) throw voucherError('The exam and country are fixed for this order.', 409);
    if (issuing && current?.payment_id) {
      const payment = await manager.getRepository('payment_transactions').findOne({ where: { id: current.payment_id }, lock: { mode: 'pessimistic_read' } });
      if (!payment || payment.user_id !== current.user_id || payment.status !== 'paid' || payment.trashed_at) {
        throw voucherError('An active, confirmed payment is required before issuing this voucher.', 409);
      }
    }
    let inventory = null;
    if (inventoryId) {
      inventory = await stock.findOne({ where: { id: inventoryId }, lock: { mode: 'pessimistic_write' } });
      if (!inventory || inventory.order_id || inventory.exam_type !== exam.exam_type || inventory.country_code !== exam.country_code) {
        throw voucherError('Choose available stock that matches the exam and country.', 409);
      }
    }
    const requestedExpiry = payload.expiresOn === undefined ? current?.expires_on ?? null : expires_on;
    const expiry = inventory ? inventory.expires_on : requestedExpiry;
    if (issuing) requireValidExpiry(expiry);
    const fields = { ...exam, discount_pkr: savings, expires_on: expiry,
      staff_note: payload.staffNote === undefined ? current?.staff_note ?? null : staffNote,
      status: issuing ? 'issued' : status || current?.status,
    };
    if (issuing) Object.assign(fields, { voucher_code: inventory?.code ?? code, issued_at: new Date(), issued_by: actorId });
    let stockToAssign = inventoryId;
    if (code) stockToAssign = await insertStock(manager, { ...exam, expires_on: expiry, code, created_by: actorId });
    if (current) await orders.update(id, fields);
    else id = (await orders.insert({ ...fields, user_id: ownerId })).identifiers[0].id;
    if (issuing) {
      await stock.update(stockToAssign, { order_id: id });
      await notifyVoucherOwner(manager, current?.user_id ?? ownerId, 'pearson', `${exam.exam_type} exam voucher issued`,
        `Your Pearson voucher for order #${id} is ready. Open My Vouchers to view the code and booking instructions.`);
    } else if (current?.voucher_code && expiry !== current.expires_on) {
      await stock.update({ order_id: id }, { expires_on: expiry });
    }
    return { id, status: fields.status };
  }).catch(translateSaveError);
}

function examVoucherRecords(source) {
  return ordersRepo(source).createQueryBuilder('v')
    .leftJoin('payment_transactions', 'p', 'p.id = v.payment_id')
    .leftJoin('payment_confirmations', 'c', 'c.payment_id = v.payment_id')
    .select(['v.id AS id', 'v.user_id AS user_id', 'v.exam_type AS exam_type', 'v.country_code AS country_code',
      'v.status AS status', 'v.discount_pkr AS discount_pkr', 'v.created_at AS created_at', 'v.trashed_at AS trashed_at',
      'v.payment_id AS paymentId', 'v.issued_at AS issued_at', 'v.issued_by AS issuedBy',
      'COALESCE(p.plan_code, c.plan_code) AS planCode', 'COALESCE(p.amount, c.amount) AS amount', 'COALESCE(p.currency, c.currency) AS currency',
      'COALESCE(p.status, IF(c.payment_id IS NOT NULL, \'paid\', NULL)) AS paymentStatus', 'p.trashed_at AS paymentArchivedAt',
      'c.confirmed_at AS paidAt', 'COALESCE(c.receipt_reference, p.provider_ref) AS receiptReference'])
    .addSelect("DATE_FORMAT(v.expires_on, '%Y-%m-%d')", 'expires_on').orderBy('v.id', 'DESC');
}

export async function listExamVoucherOrders(query) {
  await ensurePearsonVoucherTables();
  const builder = examVoucherRecords(await getPremiumBillingSource())
    .addSelect(['v.voucher_code AS voucher_code', 'v.staff_note AS staff_note'])
    .where(query.trashed === 'true' ? 'v.trashed_at IS NOT NULL' : 'v.trashed_at IS NULL');
  if (['pending', 'issued', 'used', 'cancelled'].includes(query.status)) builder.andWhere('v.status = :status', { status: query.status });
  const search = typeof query.search === 'string' ? query.search.trim().slice(0, 80) : '';
  if (search) {
    const accountId = await findActiveAccountIdByNumber(search);
    const number = readCommerceRecordId(search.replace(/^#/, ''));
    builder.andWhere('(v.voucher_code = :search OR v.user_id = :accountId OR v.id = :number OR v.payment_id = :number)', { search, accountId, number });
  }
  const page = await voucherPage(builder, query);
  const accounts = await voucherAccounts(page.items.flatMap((item) => [item.user_id, item.issuedBy]));
  return { ...page, items: page.items.map((item) => ({ ...item, customer: accounts.get(item.user_id), actor: accounts.get(item.issuedBy),
    accountNumber: accounts.get(item.user_id)?.accountNumber })) };
}

export async function listStudentExamVouchers(userId, query) {
  await ensurePearsonVoucherTables();
  const builder = examVoucherRecords(await getPremiumBillingSource()).where('v.user_id = :userId AND v.trashed_at IS NULL', { userId })
    .select(['v.id AS id', 'v.exam_type AS exam_type', 'v.country_code AS country_code', 'v.status AS status',
      'v.created_at AS created_at', 'v.payment_id AS paymentId', 'v.issued_at AS issued_at',
      "IF(v.status IN ('issued', 'used'), v.voucher_code, NULL) AS voucher_code"])
    .addSelect("DATE_FORMAT(v.expires_on, '%Y-%m-%d')", 'expires_on');
  return voucherPage(builder, query);
}

export async function listPearsonStock(query) {
  await ensurePearsonVoucherTables();
  const builder = stockRepo(await getDataSource('billing')).createQueryBuilder('s')
    .select(['s.id AS id', 's.code AS code', 's.exam_type AS exam_type', 's.country_code AS country_code',
      's.supplier_reference AS supplier_reference', 's.order_id AS order_id', 's.created_at AS created_at', 's.created_by AS created_by'])
    .addSelect("DATE_FORMAT(s.expires_on, '%Y-%m-%d')", 'expires_on')
    .orderBy('s.id', 'DESC');
  if (query.available === 'true') builder.where('s.order_id IS NULL AND (s.expires_on IS NULL OR s.expires_on >= :today)', { today: pakistanDate.format(new Date()) });
  if (EXAM_VOUCHER_TYPES.includes(query.examType)) builder.andWhere('s.exam_type = :examType', { examType: query.examType });
  if (typeof query.countryCode === 'string' && /^[A-Z]{2}$/.test(query.countryCode)) builder.andWhere('s.country_code = :countryCode', { countryCode: query.countryCode });
  const search = typeof query.search === 'string' ? query.search.trim().slice(0, 120) : '';
  if (search) builder.andWhere('(s.code = :search OR s.supplier_reference = :search OR s.id = :number)', { search, number: readCommerceRecordId(search.replace(/^#/, '')) });
  const page = await voucherPage(builder, query);
  const accounts = await voucherAccounts(page.items.map((item) => item.created_by));
  return { ...page, items: page.items.map((item) => ({ ...item, actor: accounts.get(item.created_by) })) };
}
