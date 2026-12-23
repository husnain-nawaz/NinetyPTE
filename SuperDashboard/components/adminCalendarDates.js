const DATE_LABEL = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

export const dayKey = (day) => day.toISOString().slice(0, 10);

export function parseCalendarDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(day.getTime()) && day.getUTCFullYear() > 0 && dayKey(day) === value ? day : null;
}

export function formatCalendarDate(value) {
  const date = parseCalendarDay(value);
  return date ? DATE_LABEL.format(date) : '';
}

export function formatCalendarRange(from, through) {
  const start = parseCalendarDay(from);
  const end = parseCalendarDay(through);
  if (start && end) {
    return start <= end ? DATE_LABEL.formatRange(start, end) : `${DATE_LABEL.format(start)} – ${DATE_LABEL.format(end)}`;
  }
  if (start) return `Starts ${DATE_LABEL.format(start)}`;
  if (end) return `Ends ${DATE_LABEL.format(end)}`;
  return '';
}
