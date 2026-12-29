const MAX_ACCOUNT_KEY = 0xffff_ffffn;
const OFFSET = 100_000_000_000n;
const RANGE = 900_000_000_000n;
const STEP = 37_496_281_319n;
const SHIFT = 271_828_182_845n;
const INVERSE_STEP = 54_141_848_279n;

// STEP and RANGE are coprime, so every supported account key maps to a unique number.
export function accountNumberFor({ id, accountNumberKey } = {}) {
  const key = Number(accountNumberKey ?? id);
  if (!Number.isInteger(key) || key < 1 || key > Number(MAX_ACCOUNT_KEY)) return null;
  return String(OFFSET + (BigInt(key) * STEP + SHIFT) % RANGE);
}

export function accountKeyFromNumber(value) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return null;
  const digits = String(value).trim();
  if (!/^#?[1-9]\d{11}$/.test(digits)) return null;
  const shifted = (BigInt(digits.replace(/^#/, '')) - OFFSET - SHIFT + RANGE) % RANGE;
  const key = shifted * INVERSE_STEP % RANGE;
  return key > 0n && key <= MAX_ACCOUNT_KEY ? Number(key) : null;
}

export function formatAccountNumber(value) {
  return value ? `#${value}` : '';
}
