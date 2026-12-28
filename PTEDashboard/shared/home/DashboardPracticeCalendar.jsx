import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Flame } from 'lucide-react';
import { dayKey, formatCalendarDate, parseCalendarDay } from '../../../ApexPanel/components/adminCalendarDates';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { DashboardMetric, DashboardProgressBar } from './DashboardMetric';
import { localDashboardDay } from './DashboardHomeSettings';
import { isDashboardSubscriptionActive } from './dashboardHomeApi';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_LABEL = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const DAY_LABEL = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' });
const TASK_SLUGS = {
  'Repeat Sentence': 'repeat-sentence', 'Describe Image': 'describe-image', 'Summarize Written Text': 'summarize-written-text',
  'Write Essay': 'write-essay', 'Write Email': 'write-email', 'R&W Fill in the Blanks': 'reading-writing-fill-in-the-blanks',
  'Re-order Paragraphs': 'reorder-paragraphs', 'Write From Dictation': 'write-from-dictation', 'Fill in the Blanks': 'fill-in-the-blanks',
};

export default function DashboardPracticeCalendar({ data, realtime, pending, subscription, subscriptionPending, buyPath }) {
  const [expanded, setExpanded] = useState(false);
  const [viewMonth, setViewMonth] = useState(null);
  const [selectedDay, setSelectedDay] = useState(null);
  const [skill, setSkill] = useState('Speaking');
  const today = realtime?.todayKey || localDashboardDay();
  const todayDate = parseCalendarDay(today);
  const selected = selectedDay || today;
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
  const datedTotals = realtime?.practiceByDate?.[selected];
  const todayTasks = data.todaysTasksBySkill[skill] || [];
  const premium = isDashboardSubscriptionActive(subscription);
  const taskPending = pending || subscriptionPending;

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
        const status = practiceDates.has(key) ? 'completed' : key === today ? 'pending' : 'unopened';
        const isOutsideMonth = date.getUTCMonth() !== monthNumber;
        return <button key={key} type="button" onClick={() => selectDate(key, date)} aria-pressed={selected === key}
          aria-current={key === today ? 'date' : undefined} aria-label={`${DAY_LABEL.format(date)}${pending ? '' : `, ${status === 'unopened' ? 'no practice recorded' : status}`}`}
          data-day-status={pending ? undefined : status} data-adjacent={isOutsideMonth || undefined}
          className="home-calendar-day home-tile relative grid aspect-square min-h-9 cursor-pointer place-items-center rounded-lg font-semibold focus-visible:outline-2 focus-visible:outline-theme-primary sm:min-h-10">
          {pending ? <Shimmer className="size-3.5" /> : date.getUTCDate()}
        </button>;
      })}
    </div>
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded((active) => !active)} className="home-button home-secondary w-full">
      <ChevronDown aria-hidden="true" className={`size-4 ${expanded ? 'rotate-180' : ''}`} />{expanded ? 'View less' : 'View more'}
    </button>
    <div className="home-muted flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-xs">
      {[['pending', 'Pending'], ['completed', 'Completed'], ['unopened', 'Not opened']].map(([status, label]) => <span key={status} className="flex items-center gap-1.5">
        <span data-day-status={status} className="home-calendar-day home-tile size-3 rounded-sm" />{label}
      </span>)}
    </div>
    <div data-home-skill={skill} className="home-tile space-y-3 rounded-xl p-3 sm:p-4" aria-busy={taskPending}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold sm:text-base">{selected === today ? 'Today’s Task' : `Practice on ${formatCalendarDate(selected)}`}</h3>
        <span className="home-muted flex items-center gap-1 text-xs" title="Best practice streak">
          <Flame aria-hidden="true" className="home-tone-ink size-4" />
          <DashboardMetric pending={pending} value={realtime?.bestStreakDays} format="streak" className="w-12" />
        </span>
      </div>
      <div role="group" aria-label="Daily practice skill" className="grid grid-cols-2 gap-1.5 min-[370px]:grid-cols-4">
        {Object.keys(data.todaysTasksBySkill).map((label) => <button key={label} type="button" data-home-skill={label} aria-pressed={skill === label} onClick={() => setSkill(label)}
          className={`home-button min-h-9 px-1.5 text-[11px] ${skill === label ? 'home-selected' : 'home-secondary'}`}>{label}</button>)}
      </div>
      {taskPending ? <div className="space-y-3 py-2"><Shimmer className="h-4 w-3/5" /><Shimmer className="h-2 w-full" /><Shimmer className="h-4 w-1/2" /><Shimmer className="h-2 w-full" /></div>
        : subscription === undefined ? <p className="home-muted py-2 text-sm">Study plan access could not be loaded.</p>
        : premium ? <div className="space-y-3">
          {todayTasks.map(({ label, total }) => {
            const slug = TASK_SLUGS[label];
            const key = `${skill.toLowerCase()}:${slug}`;
            const count = datedTotals?.[key] ?? (selected === today ? realtime?.practiceByTask?.[key]?.today : 0) ?? 0;
            const task = data.practiceTasks[skill]?.find(({ to }) => to.endsWith(`/${slug}`));
            return <div key={label} className="space-y-1.5">
              <div className="flex justify-between gap-2 text-xs">
                {task ? <Link to={task.to} className="min-w-0 font-semibold hover:underline">{label}</Link> : <span>{label}</span>}
                <span className="home-muted shrink-0 tabular-nums"><DashboardMetric value={realtime ? count : null} total={total} format="progress" /></span>
              </div>
              <DashboardProgressBar pct={Math.min(100, count / total * 100)} className="home-progress-track" fillClassName="home-progress-fill" />
            </div>;
          })}
        </div> : <div className="flex items-start gap-3 py-2">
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
