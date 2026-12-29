import { IsNull } from 'typeorm';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { MAX_COMMERCE_INTEGER, readCommerceRecordId } from '../../shared/commerceRecords.js';
import { findUserById } from '../auth/auth.model.js';
import { findActiveAccountIdByNumber } from '../auth/accountNumbers.model.js';
import { EXAM_VOUCHER_TYPES } from './voucherTypes.js';

const voucherCountries = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

function voucherError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

export async function saveExamVoucherOrder(payload, id = null) {
  const { userId, accountNumber, examType, countryCode, discountPkr, voucherCode = '' } = payload ?? {};
  const country = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : '';
  const code = typeof voucherCode === 'string' ? voucherCode.trim() : null;

  if (code === null || code.length > 80 || /\p{Cc}/u.test(code)) {
    throw voucherError('Enter a voucher code of up to 80 characters.');
  }
  if (!Number.isInteger(discountPkr) || discountPkr < 0 || discountPkr > MAX_COMMERCE_INTEGER) {
    throw voucherError('Enter a whole PKR discount amount of zero or more.');
  }
  let ownerId = null;
  if (id === null) {
    if (!code) throw voucherError('Enter the voucher code supplied for this exam.');
    ownerId = accountNumber === undefined ? readCommerceRecordId(userId) : await findActiveAccountIdByNumber(accountNumber);
    if (!ownerId || !await findUserById(ownerId)) throw voucherError('Enter the number of an active account.');
  }

  await ensureTables('billing', ['exam_voucher_orders']);
  const source = await getDataSource('billing');
  try {
    return await source.transaction('SERIALIZABLE', async (manager) => {
      const orders = manager.getRepository('exam_voucher_orders');
      const current = id === null ? null : await orders.findOne({ where: { id, trashed_at: IsNull() }, lock: { mode: 'pessimistic_write' } });
      if (id !== null && !current) throw voucherError('Voucher order not found.', 404);
      if (current && !['pending', 'issued'].includes(current.status)) {
        throw voucherError('This voucher order is no longer editable.', 409);
      }
      if (!EXAM_VOUCHER_TYPES.includes(examType) && (!current || examType !== current.exam_type)) {
        throw voucherError('Choose a PTE exam type.');
      }
      const validCountry = /^[A-Z]{2}$/.test(country) && country !== 'ZZ' && voucherCountries.of(country);
      if (!validCountry && country !== current?.country_code) throw voucherError('Choose a valid country.');
      if (code && (current?.status === 'issued' || current?.voucher_code)) {
        throw voucherError('This order already has a voucher code. Refresh to see its current status.', 409);
      }
      if (code && await orders.existsBy({ voucher_code: code })) {
        throw voucherError('This voucher code has already been recorded.', 409);
      }
      const fields = { exam_type: examType, country_code: country, discount_pkr: discountPkr };
      if (code) Object.assign(fields, { voucher_code: code, status: 'issued' });
      if (current) {
        await orders.update(current.id, fields);
        return { id: current.id, status: fields.status ?? current.status };
      }
      const result = await orders.insert({ ...fields, user_id: ownerId });
      return { id: result.identifiers[0].id, status: 'issued' };
    });
  } catch (error) {
    const errorCode = error.driverError?.code || error.code;
    if (['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(errorCode)) {
      throw voucherError('Another voucher order is being saved. Refresh and try again.', 409);
    }
    throw error;
  }
}
