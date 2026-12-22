export const EXAM_VOUCHER_TYPES = ['PTE Academic', 'PTE Academic UKVI', 'PTE Core'];
export const MAX_COMMERCE_INTEGER = 0xffffffff;

export function readCommerceRecordId(value) {
  const digits = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
  const id = Number(digits);
  return /^\d+$/.test(digits) && id > 0 && id <= MAX_COMMERCE_INTEGER ? id : null;
}
