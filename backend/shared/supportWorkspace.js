export const SUPPORT_CASE_STATUSES = ['open', 'in_progress', 'resolved'];
export const SUPPORT_CASE_TYPES = ['chat', 'ticket'];
export const SUPPORT_CASE_REASONS = {
  general: 'General support',
  account: 'Account access',
  billing: 'Billing and subscriptions',
  practice: 'Practice and scoring',
  recovery: 'Recovery',
  other: 'Other',
};
export const SUPPORT_CASE_BIN_STATES = ['recycle_bin', 'admin_review', 'final_bin'];
export const SUPPORT_CASE_RETENTION_STATES = ['active', ...SUPPORT_CASE_BIN_STATES];
export const SUPPORT_CASE_VIEWS = ['active', 'recycle_bin'];
export const SUPPORT_CASE_DATE_FIELDS = ['updated', 'created', 'resolved', 'trashed'];
export const SUPPORT_QUOTA_PERIODS = ['daily', 'weekly', 'monthly', 'specific_date', 'custom'];
export const SUPPORT_QUOTA_METRICS = ['worked', 'resolved'];
export const SUPPORT_TIME_ZONE = 'Asia/Karachi';
export const SUPPORT_LIMITS = {
  target: 500,
  dailyTotal: 10000,
  title: 180,
  customerName: 120,
  email: 190,
  phone: 60,
  reference: 160,
  description: 5000,
  resolution: 5000,
  note: 3000,
  trashReason: 1000,
  statusReason: 1000,
  caseAssignees: 5,
  quotaTarget: 10000,
  quotaDays: 366,
};

const dayFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: SUPPORT_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
});

export function supportDay(now = new Date()) {
  return dayFormat.format(now);
}

const offsetFormat = new Intl.DateTimeFormat('en-US', { timeZone: SUPPORT_TIME_ZONE, timeZoneName: 'longOffset' });
const dateKey = (date) => date.toISOString().slice(0, 10);

export function nextSupportDate(day, days = 1) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return dateKey(date);
}

export function supportDayBoundary(day) {
  const date = new Date(`${day}T00:00:00Z`);
  const zone = offsetFormat.formatToParts(date).find(({ type }) => type === 'timeZoneName').value;
  return new Date(`${day}T00:00:00${zone.slice(3) || 'Z'}`);
}

export function supportQuotaRange(period, anchor, customEnd) {
  const start = new Date(`${anchor}T00:00:00Z`);
  if (period === 'weekly') {
    const from = nextSupportDate(anchor, -((start.getUTCDay() + 6) % 7));
    return { startsOn: from, endsOn: nextSupportDate(from, 6) };
  }
  if (period === 'monthly') {
    start.setUTCDate(1);
    const startsOn = dateKey(start);
    start.setUTCMonth(start.getUTCMonth() + 1, 0);
    return { startsOn, endsOn: dateKey(start) };
  }
  return { startsOn: anchor, endsOn: period === 'custom' ? customEnd : anchor };
}

export function isSupportQuotaRange({ startsOn, endsOn }) {
  const span = Date.parse(endsOn) - Date.parse(startsOn);
  return span >= 0 && span < SUPPORT_LIMITS.quotaDays * 86400000;
}
