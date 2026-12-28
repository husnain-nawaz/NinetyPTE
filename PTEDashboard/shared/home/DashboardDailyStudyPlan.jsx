import { Link } from 'react-router-dom';
import { formatCalendarDate } from '../../../ApexPanel/components/adminCalendarDates';
import { DashboardLoadingLabel, DashboardMetric, DashboardProgressBar } from './DashboardMetric';
import { buildDashboardStudyPlan } from './dashboardStudyPlan';

function recommendation({ focus, isExamDay, isFinalWeek, recentAverage, targetScore }) {
  if (isExamDay) return 'Keep practice to a short review before your exam.';
  if (focus) return <>Focus on <strong>{focus.name}</strong> and review your feedback.</>;
  if (isFinalWeek) return 'Keep practice sets short and review recent mistakes.';
  if (recentAverage !== null && recentAverage >= targetScore) return 'Keep your score steady with mixed practice.';
  return 'Complete scored practice to see which question types need more attention.';
}

function StudyPlanOverview({ plan, examDate }) {
  const { daysUntilExam, recentAverage, targetSaved, targetLabel, targetScore } = plan;
  return <div className="home-tile space-y-1 rounded-lg p-3 text-xs">
    <p className="home-muted">
      {targetSaved ? 'Score target' : 'Suggested target'} <strong className="home-tone-ink">{targetLabel} · <DashboardMetric value={targetScore} format="score" /></strong>
      {recentAverage !== null && <> · Recent average <strong><DashboardMetric value={recentAverage} format="score" /></strong></>}
    </p>
    <p className="home-muted">
      {daysUntilExam === null ? 'Set an exam date to time your practice.' : <>
        Exam <time dateTime={examDate}>{formatCalendarDate(examDate)}</time>
        {daysUntilExam === 0 && ' · Today'}
        {daysUntilExam > 0 && <> · <DashboardMetric value={daysUntilExam} format="count" /> {daysUntilExam === 1 ? 'day' : 'days'} left</>}
        {daysUntilExam < 0 && ' · Set a new date to plan your next exam'}
      </>}
    </p>
    <p className="home-muted">{recommendation(plan)}</p>
  </div>;
}

export default function DashboardDailyStudyPlan({ track, skill, tasks, selectedDay, today, preferences, realtime, pending }) {
  const plan = buildDashboardStudyPlan({ track, skill, tasks, selectedDay, today, preferences, realtime });

  return <div className="space-y-3">
    {plan.hasPracticeGoal && (pending ? <div className="home-tile space-y-1 rounded-lg p-3 text-xs" aria-hidden="true">
      <p><DashboardLoadingLabel pending>Score target</DashboardLoadingLabel></p>
      <p><DashboardLoadingLabel pending>Exam countdown</DashboardLoadingLabel></p>
      <p><DashboardLoadingLabel pending>Suggested practice</DashboardLoadingLabel></p>
    </div> : <StudyPlanOverview plan={plan} examDate={preferences?.examDate} />)}
    {plan.isAfterExam && <p className="home-muted text-xs">This date is after your scheduled exam.</p>}
    {!pending && !realtime && <p className="home-muted text-xs">Practice progress could not be loaded.</p>}
    <p className="home-muted text-right text-xs">{plan.hasPracticeGoal ? 'Attempts / suggested goal' : 'Attempts'}</p>
    <ul className="space-y-3">
      {plan.rows.map(({ name, to, count, available, goal }) => (
        <li key={to} className="space-y-1.5">
          <div className="flex items-start justify-between gap-2 text-xs">
            <Link to={to} className="min-w-0 font-semibold hover:text-(--home-accent-ink)"><DashboardLoadingLabel pending={pending}>{name}</DashboardLoadingLabel></Link>
            <span className="home-muted shrink-0">
              {!pending && available === 0 && plan.hasPracticeGoal ? 'No questions available' : <DashboardMetric pending={pending} value={count} total={goal} format={goal ? 'progress' : 'count'} className="w-[5ch]" />}
            </span>
          </div>
          {(goal || (pending && plan.hasPracticeGoal)) && <DashboardProgressBar pending={pending} pct={goal ? Math.min(100, count / goal * 100) : 0}
            className="home-progress-track" fillClassName="home-progress-fill" />}
        </li>
      ))}
    </ul>
  </div>;
}
