import { Link } from 'react-router-dom';
import { DashboardLoadingLabel, DashboardMetric, DashboardProgressBar } from './DashboardMetric';
import { buildDashboardStudyPlan } from './dashboardStudyPlan';

function recommendation({ focus, daysUntilExam, recentAverage, targetScore }) {
  if (focus) return <>Focus on <strong>{focus.name}</strong>. Recent score <DashboardMetric value={focus.score} format="score" /> against a target of <DashboardMetric value={targetScore} format="score" />.</>;
  if (daysUntilExam !== null && daysUntilExam >= 0 && daysUntilExam <= 7) return 'Use the extra practice to review recent mistakes before your exam.';
  if (recentAverage !== null && recentAverage >= targetScore) return 'Keep your score steady with mixed practice.';
  return 'Complete scored practice to see which question types need more attention.';
}

function StudyPlanOverview({ plan }) {
  const { isToday, daysUntilExam, recentAverage, targetSaved, targetLabel, targetScore } = plan;
  const scoreLabel = targetSaved ? (isToday ? 'Score target' : 'Current score target') : 'Suggested target';
  return <div className="home-tile space-y-1 rounded-lg p-3 text-xs">
    <p className="home-muted">
      {scoreLabel} <strong className="home-tone-ink">{targetLabel} · <DashboardMetric value={targetScore} format="score" /></strong>
      {recentAverage !== null && <> · Recent average <strong><DashboardMetric value={recentAverage} format="score" /></strong></>}
    </p>
    <p className="home-muted">
      {daysUntilExam === null && 'Set an exam date to time your practice.'}
      {daysUntilExam === 0 && 'Exam today'}
      {daysUntilExam > 0 && <><DashboardMetric value={daysUntilExam} format="count" /> {daysUntilExam === 1 ? 'day' : 'days'} until your exam</>}
      {daysUntilExam < 0 && 'Set a new date to plan your next exam.'}
    </p>
    <p className="home-muted">{recommendation(plan)}</p>
  </div>;
}

export default function DashboardDailyStudyPlan({ track, skill, tasks, selectedDay, today, preferences, realtime, pending }) {
  const plan = buildDashboardStudyPlan({ track, skill, tasks, selectedDay, today, preferences, realtime });
  if (!plan) return null;

  const { isToday, hasCurrentPlan, rows } = plan;
  const assigned = rows.filter(({ goal }) => goal !== null);
  const completed = assigned.filter(({ count, goal }) => count >= goal).length;

  return <div className="space-y-3">
    {pending ? <div className="home-tile space-y-1 rounded-lg p-3 text-xs" aria-hidden="true">
      <p><DashboardLoadingLabel pending>Score target</DashboardLoadingLabel></p>
      <p><DashboardLoadingLabel pending>Exam countdown</DashboardLoadingLabel></p>
      <p><DashboardLoadingLabel pending>Suggested practice</DashboardLoadingLabel></p>
    </div> : <StudyPlanOverview plan={plan} />}
    {!pending && !realtime && <p className="home-muted text-xs">Practice progress could not be loaded.</p>}
    {!pending && realtime && !hasCurrentPlan && <p className="home-muted text-xs">Daily goals could not be loaded.</p>}
    <div className="home-muted flex flex-wrap items-center gap-2 text-xs">
      {!pending && assigned.length > 0 && <span className="home-tone-ink font-semibold">
        {completed === assigned.length ? 'All goals met' : <><DashboardMetric value={completed} total={assigned.length} format="progress" /> goals met</>}
      </span>}
      <span className="ml-auto">{assigned.length > 0 || pending ? 'Attempts / daily goal' : 'Attempts'}</span>
    </div>
    <ul className="space-y-3">
      {rows.map(({ name, to, count, credited, available, goal }) => (
        <li key={to} className="space-y-1.5">
          <div className="flex items-start justify-between gap-2 text-xs">
            {isToday && available !== 0 ? <Link to={to} className="min-w-0 font-semibold hover:text-(--home-accent-ink)"><DashboardLoadingLabel pending={pending}>{name}</DashboardLoadingLabel></Link>
              : <span className="min-w-0 font-semibold"><DashboardLoadingLabel pending={pending}>{name}</DashboardLoadingLabel></span>}
            <span className="home-muted shrink-0" title={isToday && count > goal && goal !== null ? `${count} total attempts` : undefined}>
              {!pending && available === 0 && isToday && goal === null ? 'No questions available' : <DashboardMetric pending={pending}
                value={isToday ? credited : count} total={goal} format={goal ? 'progress' : 'count'} animateUpdates={isToday} className="w-[5ch]" />}
            </span>
          </div>
          {(goal || pending) && <DashboardProgressBar pending={pending} pct={goal ? credited / goal * 100 : 0}
            className="home-progress-track" fillClassName="home-progress-fill" />}
        </li>
      ))}
    </ul>
  </div>;
}
