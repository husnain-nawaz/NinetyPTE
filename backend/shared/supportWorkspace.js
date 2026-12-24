export const SUPPORT_CASE_STATUSES = ['open', 'in_progress', 'resolved'];
export const SUPPORT_CASE_TYPES = ['chat', 'ticket'];
export const SUPPORT_CASE_RETENTION_STATES = ['active', 'recycle_bin', 'admin_review', 'final_bin'];
export const SUPPORT_CASE_VIEWS = ['active', 'recycle_bin', 'final_bin'];
export const SUPPORT_CASE_DATE_FIELDS = ['updated', 'created', 'resolved', 'trashed'];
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
};

const dayFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: SUPPORT_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
});

export function supportDay(now = new Date()) {
  return dayFormat.format(now);
}
