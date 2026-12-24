const numberFormat = new Intl.NumberFormat();
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
const providerLabels = {
  unknown: 'Not recorded',
  local: 'Local',
  stripe: 'Stripe',
  paypal: 'PayPal',
  jazzcash: 'JazzCash',
  easypaisa: 'Easypaisa',
  bank_transfer: 'Bank transfer',
  card: 'Card',
};

export const paymentStatuses = {
  paid: { label: 'Paid', color: '#059669', style: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300' },
  pending: { label: 'Pending', color: '#d97706', style: 'bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300' },
  failed: { label: 'Failed', color: '#e11d48', style: 'bg-rose-50 text-rose-800 dark:bg-rose-400/10 dark:text-rose-300' },
  refunded: { label: 'Refunded', color: '#7c3aed', style: 'bg-violet-50 text-violet-800 dark:bg-violet-400/10 dark:text-violet-300' },
};

export const paymentSurface = 'min-w-0 rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#14171c]';
export const paymentInput = 'block min-h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-cyan-600 dark:border-zinc-700 dark:bg-zinc-900';
export const paymentButton = 'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold hover:border-cyan-600 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900';

export function formatCount(value) {
  return numberFormat.format(value);
}

export function formatAmount(amount, currency, compact = false) {
  if (/^[A-Z]{3}$/.test(currency)) {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      currencyDisplay: 'code',
      ...(compact ? { notation: 'compact' } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    }).format(amount);
  }
  const unit = currency === 'UNKNOWN' ? 'Unspecified currency' : currency;
  return formatCount(amount) + ' ' + unit;
}

export function formatPaymentDate(value) {
  const date = value && new Date(value);
  return date && Number.isFinite(date.getTime()) ? dateFormat.format(date) : 'Not recorded';
}

export function formatProvider(provider) {
  if (!provider) return providerLabels.unknown;
  return Object.hasOwn(providerLabels, provider) ? providerLabels[provider] : provider.replace(/[_-]+/g, ' ').replace(/^\w/, (letter) => letter.toUpperCase());
}
