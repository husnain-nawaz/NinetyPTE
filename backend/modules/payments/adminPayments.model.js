import { In } from 'typeorm';
import { accountKeyFromNumber, accountNumberFor } from '../../shared/accountNumber.js';
import { findAccountIdsByNumber } from '../auth/accountNumbers.model.js';
import { getDataSource } from '../../config/database.js';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { readCommerceRecordId } from '../../shared/commerceRecords.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { checkoutProductName } from '../../shared/checkoutProducts.js';
import { User } from '../auth/user.entity.js';

const statuses = new Set(['pending', 'paid', 'failed', 'refunded']);
const providerColumn = "COALESCE(NULLIF(LOWER(TRIM(payment.provider)), ''), 'unknown')";
const currencyColumn = "COALESCE(NULLIF(UPPER(TRIM(payment.currency)), ''), 'UNKNOWN')";
const dayMilliseconds = 86400000;
const paymentColumns = [
  'payment.id AS id', 'payment.user_id AS userId', 'payment.plan_code AS planCode',
  'plan.name AS planName', providerColumn + ' AS provider', 'payment.provider_ref AS providerReference',
  'payment.amount AS amount', currencyColumn + ' AS currency', 'payment.status AS status',
  'UNIX_TIMESTAMP(payment.created_at) AS createdAtEpoch',
  'payment.trashed_at AS trashedAt',
];
const recordedMethods = new Map([
  ['card', 'Card'], ['credit_card', 'Credit card'], ['debit_card', 'Debit card'],
  ['bank_transfer', 'Bank transfer'], ['bank', 'Bank transfer'], ['wire_transfer', 'Wire transfer'],
  ['wallet', 'Wallet'], ['jazzcash', 'JazzCash'], ['easypaisa', 'Easypaisa'],
  ['paypal', 'PayPal'], ['apple_pay', 'Apple Pay'], ['google_pay', 'Google Pay'],
  ['cash', 'Cash'], ['voucher', 'Voucher'], ['manual', 'Manual'],
]);
let billingReady;

function ensurePaymentTables() {
  billingReady ??= ensureTables('billing', ['payment_transactions', 'subscription_plans']).catch((error) => {
    billingReady = undefined;
    throw error;
  });
  return billingReady;
}

function invalidFilter(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function textFilter(value, length) {
  return typeof value === 'string' ? value.trim().slice(0, length) : '';
}

function parseDay(value) {
  if (!value) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw invalidFilter('Use a valid date in YYYY-MM-DD format.');
  }
  const parsed = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.getUTCFullYear() < 1000 || parsed.toISOString().slice(0, 10) !== value) {
    throw invalidFilter('Use a valid date in YYYY-MM-DD format.');
  }
  return parsed;
}

function readFilters(query) {
  const dateFrom = parseDay(query.dateFrom);
  const dateThrough = parseDay(query.dateThrough);
  if (dateFrom && dateThrough && dateFrom > dateThrough) {
    throw invalidFilter('Choose an end date on or after the start date.');
  }
  const status = textFilter(query.status, 10);
  if (status && !statuses.has(status)) throw invalidFilter('Choose a valid payment status.');
  const pageSize = Math.min(50, Math.max(1, Math.trunc(Number(query.pageSize)) || 20));
  const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
  return {
    dateFrom,
    before: dateThrough && new Date(dateThrough.getTime() + dayMilliseconds),
    status,
    provider: textFilter(query.provider, 48).toLowerCase(),
    currency: textFilter(query.currency, 12).toUpperCase(),
    search: textFilter(query.search, 190),
    page,
    pageSize,
  };
}

async function findSearchedCustomers(search) {
  if (accountKeyFromNumber(search)) return findAccountIdsByNumber(search);
  if (!search.includes('@')) return [];
  const users = (await getDataSource('auth')).getRepository(User);
  const customer = await users.findOne({
    select: { id: true },
    where: { email: search.toLowerCase() },
  });
  return customer ? [customer.id] : [];
}

async function addCustomers(payments) {
  if (!payments.length) return payments;
  const users = (await getDataSource('auth')).getRepository(User);
  const ids = [...new Set(payments.map(({ userId }) => userId))];
  const records = await users.find({ select: { id: true, accountNumberKey: true, name: true, email: true }, where: { id: In(ids) } });
  const customers = new Map(records.map(({ accountNumberKey, ...record }) => [record.id, {
    ...record, accountNumber: accountNumberFor({ id: record.id, accountNumberKey }),
  }]));
  return payments.map(({ createdAtEpoch, ...payment }) => ({
    ...payment,
    planName: payment.planName || checkoutProductName(payment.planCode),
    createdAt: createdAtEpoch == null ? null : new Date(Number(createdAtEpoch) * 1000).toISOString(),
    customer: customers.get(Number(payment.userId)) || null,
  }));
}

function filterPayments(query, filters, customerIds) {
  const { dateFrom, before, status, currency, search } = filters;
  if (dateFrom) query.andWhere('payment.created_at >= :dateFrom', scalarFields({ dateFrom }));
  if (before) query.andWhere('payment.created_at < :before', scalarFields({ before }));
  if (status) query.andWhere('payment.status = :status', scalarFields({ status }));
  if (currency) query.andWhere(currencyColumn + ' = :currency', scalarFields({ currency }));
  if (accountKeyFromNumber(search)) {
    return query.andWhere(customerIds.length ? 'payment.user_id IN (:...customerIds)' : '1 = 0', { customerIds });
  }
  if (search) {
    const number = readCommerceRecordId(search.replace(/^#/, ''));
    const clauses = [];
    const parameters = {};
    if (number) {
      clauses.push('payment.id = :number', 'payment.user_id = :number');
      parameters.number = number;
    }
    if (customerIds.length) {
      clauses.push('payment.user_id IN (:...customerIds)');
    }
    if (search.length <= 120) {
      clauses.push("payment.provider_ref LIKE :reference ESCAPE '!'");
      parameters.reference = search.replace(/[!%_]/g, '!$&') + '%';
    }
    query.andWhere(clauses.length ? '(' + clauses.join(' OR ') + ')' : '1 = 0', {
      ...scalarFields(parameters), ...(customerIds.length && { customerIds }),
    });
  }
  return query;
}

function reportingPeriod(summary) {
  if (!summary.length) return 'day';
  const dates = summary.flatMap(({ firstAt, lastAt }) => [new Date(firstAt).getTime(), new Date(lastAt).getTime()]);
  const days = (Math.max(...dates) - Math.min(...dates)) / dayMilliseconds;
  if (days <= 45) return 'day';
  return days <= 730 ? 'month' : 'year';
}

const periodFormats = { day: '%Y-%m-%d', month: '%Y-%m', year: '%Y' };

export async function listAdminPayments(query = {}) {
  const filters = readFilters(query);
  const trashed = query.trashed === 'true';
  await ensurePaymentTables();
  const [source, customerIds] = await Promise.all([getDataSource('billing'), findSearchedCustomers(filters.search)]);
  const report = await source.transaction('REPEATABLE READ', async (manager) => {
    await manager.query("SET time_zone = '+00:00'");
    const base = manager.getRepository('payment_transactions').createQueryBuilder('payment');
    const scoped = filterPayments(base.clone(), filters, customerIds);
    if (trashed) scoped.andWhere('payment.trashed_at IS NOT NULL');
    const sources = await scoped.clone().select(providerColumn, 'provider')
      .addSelect('COUNT(*)', 'count')
      .groupBy(providerColumn).orderBy('count', 'DESC').addOrderBy('provider', 'ASC')
      .getRawMany();
    const filtered = scoped.clone();
    if (filters.provider) filtered.andWhere(providerColumn + ' = :provider', scalarFields({ provider: filters.provider }));
    const summary = await filtered.clone().select(currencyColumn, 'currency')
      .addSelect('payment.status', 'status').addSelect('COUNT(*)', 'count').addSelect('SUM(payment.amount)', 'amount')
      .addSelect('MIN(payment.created_at)', 'firstAt').addSelect('MAX(payment.created_at)', 'lastAt')
      .groupBy(currencyColumn).addGroupBy('payment.status').getRawMany();
    const listed = filtered.clone();
    if (!trashed) listed.andWhere('payment.trashed_at IS NULL');
    const total = await listed.getCount();
    const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));
    const page = Math.min(filters.page, totalPages);
    const period = reportingPeriod(summary);
    const bucket = "DATE_FORMAT(payment.created_at, '" + periodFormats[period] + "')";
    const trend = summary.length ? await filtered.clone().select(bucket, 'period')
      .addSelect('payment.status', 'status').addSelect(currencyColumn, 'currency')
      .addSelect('COUNT(*)', 'count').addSelect('SUM(payment.amount)', 'amount')
      .groupBy(bucket).addGroupBy('payment.status').addGroupBy(currencyColumn).orderBy('period', 'ASC').getRawMany() : [];
    const items = total ? await listed.leftJoin('subscription_plans', 'plan', 'plan.plan_code = payment.plan_code')
      .select(paymentColumns)
      .orderBy('payment.created_at', 'DESC').addOrderBy('payment.id', 'DESC')
      .offset((page - 1) * filters.pageSize).limit(filters.pageSize).getRawMany() : [];
    const currencyRows = await base.clone().select(currencyColumn, 'currency').distinct(true).orderBy('currency', 'ASC').getRawMany();
    return {
      items, page, pageSize: filters.pageSize, total, totalPages, period, trend,
      summary: summary.map(({ currency, status, amount, count }) => ({ currency, status, amount, count: Number(count) })),
      sources: sources.map(({ provider, count }) => ({ provider, count: Number(count) })),
      currencies: currencyRows.map(({ currency }) => currency),
    };
  });
  return { ...report, items: await addCustomers(report.items) };
}

function paymentDetails(metadataJson) {
  const data = parseJsonColumn(metadataJson, {});
  const rawMethod = data?.paymentMethod ?? data?.payment_method ?? data?.method;
  const methodKey = textFilter(rawMethod, 32).toLowerCase().replace(/[\s-]+/g, '_');
  const channelKey = textFilter(data?.channel, 20).toLowerCase();
  const paymentMethod = recordedMethods.get(methodKey) || null;
  const channel = ['web', 'mobile', 'admin', 'api', 'checkout'].includes(channelKey) ? channelKey : null;
  return { paymentMethod, channel };
}

export async function findAdminPayment(id) {
  await ensurePaymentTables();
  const source = await getDataSource('billing');
  const row = await source.getRepository('payment_transactions').createQueryBuilder('payment')
    .leftJoin('subscription_plans', 'plan', 'plan.plan_code = payment.plan_code')
    .select(paymentColumns)
    .addSelect('payment.metadata_json', 'metadataJson')
    .addSelect('payment.discount_code', 'discountCode')
    .addSelect('payment.discount_saved', 'discountSaved')
    .addSelect('payment.discount_offer_id', 'discountOfferId')
    .where('payment.id = :id', scalarFields({ id })).getRawOne();
  if (!row) return null;
  const { metadataJson, ...payment } = row;
  const [withCustomer] = await addCustomers([payment]);
  return { ...withCustomer, ...paymentDetails(metadataJson) };
}
