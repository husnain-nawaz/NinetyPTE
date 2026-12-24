import { useId, useState } from 'react';
import { ChartSkeleton, LoadingNumber, LoadingSkeleton, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { BarChart3, Pencil, Plus } from 'lucide-react';
import { SUPPORT_LIMITS, isSupportQuotaRange, nextSupportDate, supportQuotaRange } from '../../../backend/shared/supportWorkspace.js';
import { apiRequest } from '../../services/adminApiRequest';
import { SupportDialog, SupportError } from './SupportDialog';
import { BUTTON, CARD, FIELD, MUTED, PRIMARY, SUPPORT_API, useSupportData } from './supportUi';

const periodLabels = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', specific_date: 'Specific date', custom: 'Custom dates' };
const metricLabels = { worked: 'Cases worked', resolved: 'Cases resolved' };
const dateFieldLabels = { daily: 'Date', weekly: 'Date in week', monthly: 'Date in month', specific_date: 'Date', custom: 'Start date' };
const dayLabel = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' });
const reportDates = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', dateStyle: 'medium' });
const calendarDate = (value) => new Date(`${value}T00:00:00Z`);
const formatDay = (value) => dayLabel.format(calendarDate(value));
const dateLabel = (from, to) => from === to ? formatDay(from) : `${formatDay(from)} – ${formatDay(to)}`;
const reportDateLabel = (from, to) => reportDates.formatRange(calendarDate(from), calendarDate(to));
const invalidRange = `Choose a date range of up to ${SUPPORT_LIMITS.quotaDays} days.`;

function PeriodFields({ draft, onChange }) {
  const periodId = useId();
  return <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
    <div className="min-w-0 text-sm font-semibold">
      <label htmlFor={periodId}>Period</label>
      <select id={periodId} className={FIELD} name="period" value={draft.period} onChange={onChange}>
        {Object.entries(periodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </div>
    <label className="min-w-0 text-sm font-semibold">{dateFieldLabels[draft.period]}
      <input className={FIELD} name="anchor" type="date" value={draft.anchor} onChange={onChange} required />
    </label>
    {draft.period === 'custom' && <label className="min-w-0 text-sm font-semibold">End date
      <input className={FIELD} name="endsOn" type="date" min={draft.anchor} value={draft.endsOn} onChange={onChange} required />
    </label>}
  </div>;
}

function readPeriod({ period, anchor, endsOn }) {
  if (!anchor || (period === 'custom' && !endsOn)) return null;
  const range = supportQuotaRange(period, anchor, endsOn);
  return isSupportQuotaRange(range) ? range : null;
}

function chartBuckets(days, from, to) {
  const span = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
  const step = Math.ceil(span / 14);
  const values = Array.from({ length: Math.ceil(span / step) }, (_, index) => ({
    from: nextSupportDate(from, index * step), to: nextSupportDate(from, Math.min(span - 1, (index + 1) * step - 1)), worked: 0, resolved: 0,
  }));
  for (const entry of days) {
    const index = Math.floor((Date.parse(entry.day) - Date.parse(from)) / (86400000 * step));
    values[index].worked += entry.worked;
    values[index].resolved += entry.resolved;
  }
  return values;
}

function ActivityGraph({ report, from, to, loading }) {
  const buckets = report ? chartBuckets(report.days, from, to) : [];
  const max = Math.max(1, ...buckets.map(({ worked }) => worked));
  return <figure className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-zinc-800/60">
    <figcaption className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-semibold">Case activity</span>
      <span className="flex flex-wrap gap-3 text-xs">
        <span><span aria-hidden="true" className="mr-1 inline-block size-2 rounded-sm bg-cyan-600" />Worked</span>
        <span><span aria-hidden="true" className="mr-1 inline-block size-2 rounded-sm bg-emerald-500" />Resolved</span>
      </span>
    </figcaption>
    {loading ? <ChartSkeleton label="Loading case activity" className="h-20" /> : <div className="flex h-20 items-end gap-1 border-b border-slate-300 dark:border-zinc-600" role="img"
      aria-label={buckets.map((bucket) => `${dateLabel(bucket.from, bucket.to)}: ${bucket.worked} worked, ${bucket.resolved} resolved`).join('. ')}>
      {buckets.map((bucket) => (
        <div key={bucket.from} className="flex h-full min-w-0 flex-1 items-end justify-center gap-px"
          title={`${dateLabel(bucket.from, bucket.to)} · ${bucket.worked} worked · ${bucket.resolved} resolved`}>
          <span className="max-w-5 flex-1 rounded-t-sm bg-cyan-600" style={{ height: `${bucket.worked / max * 100}%` }} />
          <span className="max-w-5 flex-1 rounded-t-sm bg-emerald-500" style={{ height: `${bucket.resolved / max * 100}%` }} />
        </div>
      ))}
    </div>}
    <div aria-hidden="true" className="flex justify-between text-xs text-slate-600 dark:text-zinc-400"><span>{formatDay(from)}</span><span>{formatDay(to)}</span></div>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
      <p><LoadingNumber loading={loading} value={report?.worked} /> cases worked</p>
      <p><LoadingNumber loading={loading} value={report?.resolved} /> cases resolved</p>
    </div>
    <p className="text-xs text-slate-600 dark:text-zinc-400">Totals count distinct cases. Each bar counts activity within its date range.</p>
  </figure>;
}

function QuotaDialog({ agent, quota, today, onClose, onSaved }) {
  const [draft, setDraft] = useState({ period: quota?.period ?? 'daily', anchor: quota?.startsOn ?? today,
    endsOn: quota?.endsOn ?? today, target: quota?.target ?? '', metric: quota?.metric ?? 'resolved' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const change = ({ target }) => setDraft((value) => ({ ...value, [target.name]: target.value }));

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    const range = readPeriod(draft);
    setError(range ? '' : invalidRange);
    if (!range) return;
    setBusy(true);
    try {
      await apiRequest(`${SUPPORT_API}/agents/${agent.userId}/quotas${quota ? `/${quota.id}` : ''}`, {
        method: quota ? 'PATCH' : 'POST',
        body: JSON.stringify({ ...draft, target: Number(draft.target), ...(quota && { version: quota.version }) }),
      });
      onSaved(draft, range, quota ? 'Quota updated.' : 'Quota assigned.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <SupportDialog title={quota ? 'Edit quota' : 'Assign quota'} busy={busy} onClose={onClose}>
    <form onSubmit={save} className="space-y-3">
      <p className="font-semibold">{agent.name}</p>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <PeriodFields draft={draft} onChange={change} />
        <div className="grid grid-cols-2 gap-2">
          <label className="min-w-0 text-sm font-semibold">Work to count
            <select className={FIELD} name="metric" value={draft.metric} onChange={change}>
              {Object.entries(metricLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-sm font-semibold">Target
            <input className={FIELD} name="target" type="number" min={1} max={SUPPORT_LIMITS.quotaTarget} value={draft.target} onChange={change} required />
          </label>
        </div>
      </fieldset>
      <SupportError>{error}</SupportError>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={BUTTON} disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className={PRIMARY} disabled={busy}>{busy ? 'Saving…' : 'Save quota'}</button>
      </div>
    </form>
  </SupportDialog>;
}

export default function SupportPerformancePanel({ isAdmin, agents, today, initialAgent, agentsPending, agentsError, onRetryAgents }) {
  const [agentId, setAgentId] = useState(initialAgent || String(agents.find(({ available }) => available)?.userId ?? agents[0]?.userId ?? ''));
  const [draft, setDraft] = useState({ period: 'weekly', anchor: today, endsOn: today });
  const [range, setRange] = useState(() => supportQuotaRange('weekly', today));
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(null);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const agent = agents.find(({ userId }) => String(userId) === agentId) ?? agents[0];
  const params = new URLSearchParams({ from: range.startsOn, to: range.endsOn, ...(isAdmin && agent && { agentId: agent.userId }) });
  const { data, pending, error } = useSupportData(isAdmin && !agent ? null : `${SUPPORT_API}/performance?${params}`, revision);
  const loading = agentsPending || (pending && !data);

  function viewReport(event) {
    event.preventDefault();
    const selectedRange = readPeriod(draft);
    setFormError(selectedRange ? '' : invalidRange);
    if (selectedRange) setRange(selectedRange);
  }

  function quotaSaved({ period, anchor, endsOn }, savedRange, message) {
    setEditing(null);
    setNotice(message);
    setFormError('');
    setDraft({ period, anchor, endsOn });
    setRange(savedRange);
    setRevision((previous) => previous + 1);
  }

  return <section className={`${CARD} space-y-4`} aria-labelledby="support-performance-heading">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="space-y-1">
        <h2 id="support-performance-heading" className="flex items-center gap-2 font-bold"><BarChart3 aria-hidden="true" className="size-4" />{isAdmin ? 'Agent performance' : 'My performance'}</h2>
        <p className={MUTED}>{reportDateLabel(range.startsOn, range.endsOn)} · Pakistan time</p>
      </div>
      {isAdmin && agent?.available && <button type="button" className={PRIMARY} onClick={() => setEditing('new')}
        aria-haspopup="dialog"><Plus aria-hidden="true" className="size-4" /> Assign quota</button>}
    </div>
    <form className="space-y-2" onSubmit={viewReport}>
      {isAdmin && <label className="block text-sm font-semibold">Support agent
        <select className={FIELD} value={agent?.userId ?? ''} disabled={!agent}
          onChange={(event) => { setAgentId(event.target.value); setNotice(''); }}>
          {!agent && <option value="">Choose an agent</option>}
          {agents.map(({ userId, name, active }) => <option key={userId} value={userId}>{name}{active ? '' : ' (inactive)'}</option>)}
        </select>
      </label>}
      <PeriodFields draft={draft} onChange={({ target }) => setDraft((previous) => ({ ...previous, [target.name]: target.value }))} />
      <button type="submit" className={BUTTON} disabled={isAdmin && !agent}>Show report</button>
      <SupportError>{formError}</SupportError>
    </form>
    {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
    <div className="space-y-3" aria-label="Performance results">
    {agentsError || error ? <div className="space-y-2">
      <SupportError>{(agentsError || error).message}</SupportError>
      <button type="button" className={BUTTON} onClick={agentsError ? onRetryAgents : () => setRevision((previous) => previous + 1)}>Retry report</button>
    </div> : isAdmin && !agent && !loading ? <p className={MUTED}>Add a support agent in Roles to assign a quota.</p> : (data || loading) && <>
      <ActivityGraph report={data} loading={loading} from={range.startsOn} to={range.endsOn} />
      <h3 className="font-semibold">Assigned quotas</h3>
      {loading && <LoadingSkeleton label="Loading quotas" className="space-y-2 py-3">
        <div className="flex justify-between gap-3"><Shimmer className="h-4 w-28" /><Shimmer className="h-4 w-16" /></div>
        <Shimmer className="h-2 w-full" />
      </LoadingSkeleton>}
      {data?.quotas.length === 0 && <p className={MUTED}>No quotas in this report period.</p>}
      <ul className="divide-y divide-slate-200 dark:divide-zinc-800">
        {data?.quotas.map((quota) => <li key={quota.id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="text-sm font-semibold">{metricLabels[quota.metric]}</p>
              <p className="text-sm font-semibold">{quota.completed} / {quota.target} · {Math.round(quota.completed / quota.target * 100)}%</p>
            </div>
            <p className="text-xs text-slate-600 dark:text-zinc-400">{periodLabels[quota.period]} · {reportDateLabel(quota.startsOn, quota.endsOn)}</p>
            <progress className="block h-2 w-full accent-cyan-700" max={quota.target} value={Math.min(quota.completed, quota.target)} aria-label={`${metricLabels[quota.metric]} quota`} />
          </div>
          {isAdmin && <button type="button" className={BUTTON} aria-label={`Edit ${periodLabels[quota.period].toLowerCase()} quota for ${metricLabels[quota.metric].toLowerCase()}`}
            aria-haspopup="dialog" onClick={() => setEditing(quota)}><Pencil aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Edit</span></button>}
        </li>)}
      </ul>
    </>}
    </div>
    {editing && <QuotaDialog agent={agent} quota={editing === 'new' ? null : editing} today={today} onClose={() => setEditing(null)} onSaved={quotaSaved} />}
  </section>;
}
