export const EXAM_VOUCHER_TYPES = ['PTE Academic', 'PTE Academic UKVI', 'PTE Core'];
export const MAX_COMMERCE_INTEGER = 0xffffffff;

export function readCommerceRecordId(value) {
  const digits = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
  const id = Number(digits);
  return /^\d+$/.test(digits) && id > 0 && id <= MAX_COMMERCE_INTEGER ? id : null;
}

export function discountStatus(discount, now = Date.now()) {
  if (Number(discount.is_active) !== 1) return 'Paused';
  if (discount.expires_at && Date.parse(discount.expires_at) <= now) return 'Expired';
  if (discount.max_uses != null && Number(discount.used_count) >= Number(discount.max_uses)) return 'Usage limit reached';
  return 'Available';
}
