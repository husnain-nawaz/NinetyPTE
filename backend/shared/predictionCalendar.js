const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
});
const monthFormat = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' });
const monthNames = Array.from({ length: 12 }, (_, index) => monthFormat.format(new Date(Date.UTC(2000, index, 1))).toLowerCase());

export function normalizePredictionMonth(value) {
  if (typeof value !== 'string') return '';
  const month = value.trim().toLowerCase();
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return month;
  const named = /^([a-z]+)\s+(\d{4})$/.exec(month);
  if (!named) return '';
  const index = monthNames.findIndex((name) => name === named[1] || name.slice(0, 3) === named[1]);
  return index < 0 ? '' : `${named[2]}-${String(index + 1).padStart(2, '0')}`;
}

export function getPredictionCalendar(now = new Date()) {
  const parts = Object.fromEntries(calendar.formatToParts(now).map(({ type, value }) => [type, value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const day = Date.parse(today);
  const daysAgo = (days) => new Date(day - days * 86_400_000).toISOString().slice(0, 10);
  return { today, month: today.slice(0, 7), recentSince: daysAgo(29), weekSince: daysAgo(6) };
}

export function getPredictionMonthTags(month) {
  const [year, index] = month.split('-');
  const name = monthNames[Number(index) - 1];
  return [month, `${name} ${year}`, `${name.slice(0, 3)} ${year}`];
}

export function isAppearanceDate(value, today) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '2000-01-01' || value > today) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export const MIN_RECENT_APPEARANCE_REPORTERS = 2;

export function isReportedPrediction(signal) {
  return (signal?.recentReporters ?? 0) >= MIN_RECENT_APPEARANCE_REPORTERS;
}
