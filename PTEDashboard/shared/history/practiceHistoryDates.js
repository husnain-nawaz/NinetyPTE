import { formatCalendarRange, parseCalendarDay } from '../../../ApexPanel/components/adminCalendarDates.js';
import { toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets.js';

export const PRACTICE_HISTORY_PERIODS = [
  { id: 'latest', label: 'Latest practice' },
  { id: 'today', label: 'Today', days: 1 },
  { id: '7d', label: 'Last 7 days', days: 7 },
  { id: '15d', label: 'Last 15 days', days: 15 },
  { id: '30d', label: 'Last 30 days', days: 30 },
  { id: '60d', label: 'Last 60 days', days: 60 },
  { id: 'custom', label: 'Custom' },
];

export function localPracticeDay(date = new Date()) {
  return toDatetimeLocalValue(date).slice(0, 10);
}

export function readPracticeHistorySelection(params, today) {
  const period = PRACTICE_HISTORY_PERIODS.find(({ id }) => id === params.get('period')) ?? PRACTICE_HISTORY_PERIODS[0];
  if (period.id !== 'custom') return { period, label: period.label };

  const from = params.get('from');
  const through = params.get('through') || from;
  if (!parseCalendarDay(from) || !parseCalendarDay(through) || from > through || through > today) {
    const latest = PRACTICE_HISTORY_PERIODS[0];
    return { period: latest, label: latest.label };
  }
  return { period, from, through, label: formatCalendarRange(from, through) };
}

function shiftLocalDay(value, days) {
  const date = new Date(`${value}T00:00:00`);
  date.setDate(date.getDate() + days);
  return date;
}

export function practiceHistoryBounds(from, through) {
  return { createdFrom: shiftLocalDay(from, 0).toISOString(), createdBefore: shiftLocalDay(through, 1).toISOString() };
}

export function getPracticeHistoryBounds({ period, from, through }, today) {
  if (period.id === 'latest') return {};
  if (period.id === 'custom') return practiceHistoryBounds(from, through);
  return practiceHistoryBounds(localPracticeDay(shiftLocalDay(today, 1 - period.days)), today);
}
