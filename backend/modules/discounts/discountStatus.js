export function discountStatus(discount, now = Date.now()) {
  if (Number(discount.is_draft) === 1) return 'Draft';
  if (Number(discount.is_active) !== 1) return 'Paused';
  if (discount.expires_at && Date.parse(discount.expires_at) <= now) return 'Expired';
  if (discount.starts_at && Date.parse(discount.starts_at) > now) return 'Scheduled';
  if (discount.max_uses != null && Number(discount.used_count) >= Number(discount.max_uses)) return 'Usage limit reached';
  return 'Available';
}
