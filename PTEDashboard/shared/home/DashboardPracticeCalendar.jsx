import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Flame } from 'lucide-react';
import { dayKey, parseCalendarDay } from '../../../ApexPanel/components/adminCalendarDates';
import { studyGoalProgress } from '../../../backend/shared/dashboardStudyGoals';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { DashboardMetric } from './DashboardMetric';
import DashboardDailyStudyPlan from './DashboardDailyStudyPlan';
import { localDashboardDay } from './DashboardHomeSettings';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_LABEL = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const DAY_LABEL = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' });
const DAY_STATUSES = [['pending', 'Pending'], ['completed', 'Completed'], ['practiced', 'Practiced'], ['unopened', 'Not opened']];

function practiceDayStatus(realtime, day, today, practiceDates) {
  if (day > today) return 'unopened';
  const goals = realtime?.studyPlans?.[day];
  const { total, completed } = studyGoalProgress(goals, realtime?.practiceByDate?.[day]);
  if (total) return completed === total ? 'completed' : 'pending';
  if (practiceDates.has(day)) return 'practiced';
  return day === today ? 'pending' : 'unopened';
}

export default function DashboardPracticeCalendar({ track, data, realtime, pending, preferences, preferencesPending, studyPlanAccess, subscriptionPending, buyPath }) {
  const [expanded, setExpanded] = useState(false);
  const [viewMonth, setViewMonth] = useState(null);
  const [selectedDay, setSelectedDay] = useState(null);
  const [skill, setSkill] = useState('Speaking');
  const today = localDashboardDay();
  const examDate = preferences?.examDate;
  const todayDate = parseCalendarDay(today);
  const selected = selectedDay || today;
  const isFuture = selected > today;
  const month = viewMonth || new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth(), 1));
  const monthNumber = month.getUTCMonth();
  const year = month.getUTCFullYear();
  const firstWeekday = month.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthNumber + 1, 0)).getUTCDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  const isCurrentMonth = monthNumber === todayDate.getUTCMonth() && year === todayDate.getUTCFullYear();
  const selectedDate = parseCalendarDay(selected);
  const hasSelectedWeek = selectedDate.getUTCMonth() === monthNumber && selectedDate.getUTCFullYear() === year;
  const weekStart = hasSelectedWeek ? Math.floor((firstWeekday + selectedDate.getUTCDate() - 1) / 7) * 7 : 0;
  const fromCell = expanded ? 0 : isCurrentMonth || hasSelectedWeek ? weekStart : 0;
  const cells = Array.from({ length: expanded ? totalCells : 14 }, (_, index) => new Date(Date.UTC(year, monthNumber, fromCell + index + 1 - firstWeekday)));
  const practiceDates = new Set(realtime?.practicedDateKeys);
  const tasks = data.practiceTasks[skill];
  const planPending = pending || (selected === today && preferencesPending);
  const taskPending = !isFuture && (subscriptionPending || (studyPlanAccess === true && planPending));

  function moveMonth(offset) {
    setViewMonth(new Date(Date.UTC(year, monthNumber + offset, 1)));
  }

  function selectDate(key, date) {
    setSelectedDay(key);
    if (date.getUTCMonth() !== monthNumber) setViewMonth(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)));
  }

  return <section aria-label="Practice calendar" className="home-panel space-y-4 p-4 sm:p-5">
    <div className="flex items-center justify-between gap-2">
      <button type="button" className="home-icon-button" aria-label="Previous practice month" onClick={() => moveMonth(-1)}><ChevronLeft aria-hidden="true" className="size-5" /></button>
      <h2 className="text-sm font-bold sm:text-base" aria-live="polite">{MONTH_LABEL.format(month)}</h2>
      <button type="button" className="home-icon-button" aria-label="Next practice month" onClick={() => moveMonth(1)}><ChevronRight aria-hidden="true" className="size-5" /></button>
    </div>
    <div className="grid grid-cols-7 gap-1.5 text-center text-xs" aria-busy={pending}>
      {WEEKDAYS.map((day) => <span key={day} aria-label={day} className="home-muted py-1 font-semibold">{day}</span>)}
      {cells.map((date) => {
        const key = dayKey(date);
        const status = practiceDayStatus(realtime, key, today, practiceDates);
        const isOutsideMonth = date.getUTCMonth() !== monthNumber;
        const isExamDate = key === examDate;
        return <button key={key} type="button" data-calendar-day={key} onClick={() => selectDate(key, date)} aria-pressed={selected === key}
          aria-current={key === today ? 'date' : undefined} aria-label={`${DAY_LABEL.format(date)}${isExamDate ? ', exam date' : ''}${pending ? '' : `, ${key > today ? 'upcoming' : status === 'unopened' ? 'no practice recorded' : status}`}`}
          data-day-status={pending ? undefined : status} data-adjacent={isOutsideMonth || undefined}
          className="home-calendar-day home-tile relative grid aspect-square min-h-9 cursor-pointer place-items-center rounded-lg font-semibold focus-visible:outline-2 focus-visible:outline-theme-primary sm:min-h-10">
          {pending ? <Shimmer className="size-3.5" /> : date.getUTCDate()}
          {isExamDate && <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-theme-primary" />}
        </button>;
      })}
    </div>
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded((active) => !active)} className="home-button home-secondary w-full">
      <ChevronDown aria-hidden="true" className={`size-4 ${expanded ? 'rotate-180' : ''}`} />{expanded ? 'View less' : 'View more'}
    </button>
    <div className="home-muted flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-xs">
      {DAY_STATUSES.map(([status, label]) => <span key={status} className="flex items-center gap-1.5">
        <span data-day-status={status} className="home-calendar-day home-tile size-3 rounded-sm" />{label}
      </span>)}
      {examDate && <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-theme-primary" />Exam date</span>}
    </div>
    <div data-home-skill={skill} className="home-tile space-y-3 rounded-xl p-3 sm:p-4" aria-busy={taskPending}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold sm:text-base">{selected === today ? 'Today’s Task' : 'Daily Practice'}</h3>
        <span className="home-muted flex items-center gap-1 text-xs" title="Best practice streak">
          <Flame aria-hidden="true" className="home-tone-ink size-4" />
          <DashboardMetric pending={pending} value={realtime?.bestStreakDays} format="streak" className="w-12" />
        </span>
      </div>
      {!isFuture && <div role="group" aria-label="Daily practice skill" className="grid grid-cols-2 gap-1.5 min-[370px]:grid-cols-4">
        {Object.keys(data.practiceTasks).map((label) => <button key={label} type="button" data-home-skill={label} aria-pressed={skill === label} onClick={() => setSkill(label)}
          className={`home-button min-h-9 px-1.5 text-[11px] ${skill === label ? 'home-selected' : 'home-secondary'}`}>{label}</button>)}
      </div>}
      {isFuture ? <p className="home-muted py-2 text-sm">Practice will be available on that day.</p>
        : subscriptionPending ? <div className="space-y-3 py-2"><Shimmer className="h-4 w-3/5" /><Shimmer className="h-2 w-full" /><Shimmer className="h-4 w-1/2" /><Shimmer className="h-2 w-full" /></div>
        : studyPlanAccess === undefined ? <p className="home-muted py-2 text-sm">Study plan access could not be loaded.</p>
        : studyPlanAccess ? <DashboardDailyStudyPlan track={track} skill={skill} tasks={tasks} selectedDay={selected} today={today}
          preferences={preferences} realtime={realtime} pending={planPending} /> : <div className="flex items-start gap-3 py-2">
          <ClipboardList aria-hidden="true" className="home-tone-ink size-5 shrink-0" />
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">{skill} Task</h4>
            <p className="home-muted text-sm">Upgrade to view your study plan.</p>
            <Link to={buyPath} className="home-button home-upgrade min-h-9">Upgrade</Link>
          </div>
        </div>}
    </div>
  </section>;
}
