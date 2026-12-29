import { useState } from 'react';
import { CalendarDays, Pencil, Plus, Search, UserRound, UserRoundCheck, UserRoundX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SUPPORT_LIMITS, supportDay } from '../../../backend/shared/supportWorkspace.js';
import { apiRequest } from '../../services/adminApiRequest';
import { setDashboardRoleAssignment } from '../../services/apexPanelApi';
import AccountConfirmationDialog from '../AccountConfirmationDialog';
import { SupportDialog, SupportError } from './SupportDialog';
import { BUTTON, CARD, FIELD, MUTED, PRIMARY, SUPPORT_API, useSupportData } from './supportUi';

export function AgentProgress({ agent }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-sm font-semibold">{agent.dailyTarget > 0 ? `${agent.resolvedTotal} / ${agent.dailyTarget}` : agent.resolvedTotal} chats resolved</p>
        {agent.manualTotal !== null && <p className="text-xs text-slate-600 dark:text-zinc-400">Manual total · {agent.recordedTotal} recorded</p>}
      </div>
      {agent.dailyTarget > 0 ? <progress max={agent.dailyTarget} value={Math.min(agent.resolvedTotal, agent.dailyTarget)} aria-label="Daily chat target progress"
        className="block h-2 w-full accent-cyan-700" /> : <p className="text-xs text-slate-600 dark:text-zinc-400">Daily target pending</p>}
    </div>
  );
}

function AgentDialog({ roleId, agent, onClose, onSaved }) {
  const [email, setEmail] = useState('');
  const [target, setTarget] = useState(agent?.dailyTarget ? String(agent.dailyTarget) : '');
  const [candidate, setCandidate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (!agent && !candidate) {
        const params = new URLSearchParams({ email: email.trim() });
        const found = await apiRequest(`${SUPPORT_API}/agent-candidate?${params}`);
        if (found.enrolled) throw new Error('This account is already on the support team.');
        setCandidate(found);
        return;
      }
      const dailyTarget = Number(target);
      if (agent) {
        await apiRequest(`${SUPPORT_API}/agents/${agent.userId}`, {
          method: 'PATCH', body: JSON.stringify({ dailyTarget, version: agent.version }),
        });
      } else {
        await setDashboardRoleAssignment(roleId, candidate.id, true, { dailyTarget });
      }
      onSaved(agent ? 'Daily target updated.' : 'Tawk Support Agent role assigned.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SupportDialog title={agent ? 'Edit daily target' : 'Assign Tawk Support Agent'} busy={busy} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {!agent && <label className="block text-sm font-semibold">Existing NinetyPTE account email
          <input className={FIELD} type="email" maxLength={SUPPORT_LIMITS.email} autoComplete="off" required disabled={busy}
            value={email} onChange={(event) => { setEmail(event.target.value); setCandidate(null); setError(''); }} />
        </label>}
        {(agent || candidate) && <>
          <div className="min-w-0 break-words rounded-lg bg-slate-100 p-3 text-sm dark:bg-zinc-800">
            <p className="font-semibold">{(agent || candidate).name}</p>
            <p className={MUTED}>{(agent || candidate).email}</p>
          </div>
          <label className="block text-sm font-semibold">Daily chat resolution target
            <input className={FIELD} type="number" min={1} max={SUPPORT_LIMITS.target} step={1} required disabled={busy}
              value={target} onChange={(event) => setTarget(event.target.value)} />
          </label>
        </>}
        <SupportError>{error}</SupportError>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BUTTON} disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className={PRIMARY} disabled={busy}>
            {!agent && !candidate && <Search aria-hidden="true" className="size-4" />}
            {busy ? 'Working…' : agent ? 'Save target' : candidate ? 'Grant Support access' : 'Find account'}
          </button>
        </div>
      </form>
    </SupportDialog>
  );
}

function DailyTotalDialog({ agent, day, onClose, onSaved }) {
  const [total, setTotal] = useState(String(agent.manualTotal ?? agent.recordedTotal));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(resolvedTotal) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`${SUPPORT_API}/agents/${agent.userId}/daily-total`, {
        method: 'PUT', body: JSON.stringify({ day, resolvedTotal }),
      });
      onSaved(resolvedTotal === null ? 'Recorded chat count restored.' : 'Manual resolved total saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SupportDialog title="Edit resolved total" busy={busy} onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); save(Number(total)); }} className="space-y-4">
        <div className="break-words text-sm"><p className="font-semibold">{agent.name}</p><p className={MUTED}>{day} · {agent.recordedTotal} recorded chats</p></div>
        <label className="block text-sm font-semibold">Total resolved chats
          <input className={FIELD} type="number" min={0} max={SUPPORT_LIMITS.dailyTotal} step={1} required disabled={busy}
            value={total} onChange={(event) => setTotal(event.target.value)} />
        </label>
        <SupportError>{error}</SupportError>
        <div className="flex flex-wrap justify-end gap-2">
          {agent.manualTotal !== null && <button type="button" className={BUTTON} disabled={busy} onClick={() => save(null)}>Use recorded count</button>}
          <button type="button" className={BUTTON} disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className={PRIMARY} disabled={busy || !total}>{busy ? 'Saving…' : 'Save total'}</button>
        </div>
      </form>
    </SupportDialog>
  );
}

function SupportTeamPanel({ roleId, agents, day, today, onDayChange, onRefresh, pending, loadError }) {
  const [dialog, setDialog] = useState(null);
  const [statusChange, setStatusChange] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  function saved(message) {
    setDialog(null);
    setNotice(message);
    setError('');
    onRefresh();
  }

  async function changeStatus(agent) {
    setStatusChange(null);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await setDashboardRoleAssignment(roleId, agent.userId, !agent.active, { version: agent.version });
      saved(agent.active ? 'Agent deactivated.' : 'Agent activated.');
    } catch (err) {
      setError(err.message);
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="role-users-heading" aria-labelledby="support-team-heading" className={`${CARD} space-y-4`}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="support-team-heading" className="font-bold">Support agents</h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="block text-xs font-semibold">Report date · Pakistan time
            <input className={FIELD} type="date" value={day} max={today} onChange={(event) => event.target.value && onDayChange(event.target.value)} />
          </label>
          <button type="button" className={PRIMARY} onClick={() => setDialog({ kind: 'agent' })}><Plus aria-hidden="true" className="size-4" /> Assign agent</button>
        </div>
      </header>
      <SupportError>{error}</SupportError>
      {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
      {pending ? <p role="status" className="sr-only">Loading support agents</p> : loadError ? <div className="space-y-2">
        <SupportError>{loadError.message}</SupportError><button type="button" className={BUTTON} onClick={onRefresh}>Retry</button>
      </div> : !agents.length ? <p className={MUTED}>No agents assigned yet.</p> : (
        <ul className="divide-y divide-slate-200 dark:divide-zinc-800">
          {agents.map((agent) => (
            <li key={agent.userId} className="grid gap-3 py-4 lg:grid-cols-[minmax(10rem,1fr)_minmax(9rem,0.8fr)_auto] lg:items-center">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-cyan-50 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200"><UserRound aria-hidden="true" className="size-4" /></span>
                <div className="min-w-0 break-words text-sm">
                  <p className="font-semibold">{agent.name}</p>
                  <p className="text-xs text-slate-600 dark:text-zinc-400">{[agent.email, agent.accountNumber && `#${agent.accountNumber}`, agent.active ? (agent.available ? 'Active' : 'Account unavailable') : 'Inactive'].filter(Boolean).join(' · ')}</p>
                </div>
              </div>
              <AgentProgress agent={agent} />
              <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                <Link className={BUTTON} to={`?view=support&agent=${agent.accountNumber ?? agent.userId}`}>View cases</Link>
                <Link className={BUTTON} to={`?view=support&tab=performance&agent=${agent.accountNumber ?? agent.userId}`}>Quotas</Link>
                <button type="button" className={BUTTON} aria-label={`Edit target for ${agent.name}`} title="Edit target" onClick={() => setDialog({ kind: 'agent', agent })}>
                  <Pencil aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Target</span>
                </button>
                <button type="button" className={BUTTON} aria-label={`Edit resolved total for ${agent.name}`} title="Edit resolved total" onClick={() => setDialog({ kind: 'total', agent })}>
                  <CalendarDays aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Total</span>
                </button>
                <button type="button" disabled={busy} className={BUTTON} onClick={() => setStatusChange(agent)}>
                  {agent.active ? <UserRoundX aria-hidden="true" className="size-4" /> : <UserRoundCheck aria-hidden="true" className="size-4" />}
                  {agent.active ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {dialog?.kind === 'agent' && <AgentDialog roleId={roleId} agent={dialog.agent} onClose={() => setDialog(null)} onSaved={saved} />}
      {dialog?.kind === 'total' && <DailyTotalDialog agent={dialog.agent} day={day} onClose={() => setDialog(null)} onSaved={saved} />}
      {statusChange && <AccountConfirmationDialog title={statusChange.active ? 'Deactivate agent?' : 'Activate agent?'} danger={statusChange.active}
        confirmLabel={statusChange.active ? 'Deactivate agent' : 'Activate agent'}
        description={statusChange.active ? `${statusChange.name} will lose access to the ApexPanel support workspace. Their case history remains available to administrators.`
          : `${statusChange.name} will be able to access cases assigned to their account.`}
        onCancel={() => setStatusChange(null)} onConfirm={() => changeStatus(statusChange)} />}
    </section>
  );
}

export default function SupportRoleAssignments({ roleId }) {
  const [day, setDay] = useState(supportDay);
  const [revision, setRevision] = useState(0);
  const { data, error, pending } = useSupportData(`${SUPPORT_API}/workspace?day=${day}`, revision);
  const refresh = () => setRevision((value) => value + 1);
  return <SupportTeamPanel roleId={roleId} agents={data?.agents ?? []} day={day} today={data?.today ?? supportDay()}
    onDayChange={setDay} onRefresh={refresh} pending={pending && !data} loadError={error} />;
}
