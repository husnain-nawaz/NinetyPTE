const pakistanWeekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Karachi', weekday: 'short' });
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function matchesPromotionSchedule(promotion, now = new Date()) {
  if (!promotion) return false;
  const { startsAt, endsAt, scheduleDays } = promotion;
  if (startsAt && !(Date.parse(startsAt) <= now.getTime())) return false;
  if (endsAt && !(Date.parse(endsAt) >= now.getTime())) return false;
  return !scheduleDays?.length || scheduleDays.includes(weekdays.indexOf(pakistanWeekday.format(now)));
}
