import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Inbox } from 'lucide-react';
import { supportDay } from '../../backend/shared/supportWorkspace.js';
import SupportInboxDialog from './support/SupportInboxDialog';
import SupportCasesPanel from './support/SupportCasesPanel';
import SupportPerformancePanel from './support/SupportPerformancePanel';
import { AgentProgress } from './support/SupportTeamPanel';
import { SupportError } from './support/SupportDialog';
import { BUTTON, CARD, MUTED, PRIMARY, SUPPORT_API, useSupportData } from './support/supportUi';

export default function SupportPanel({ isAdmin, canRecover }) {
  const [params, setParams] = useSearchParams();
  const requestedAgent = params.get('agent') ?? '';
  const [revision, setRevision] = useState(0);
  const [workspaceRevision, setWorkspaceRevision] = useState(0);
  const [inboxOpen, setInboxOpen] = useState(false);
  const refresh = () => setRevision((value) => value + 1);
  const refreshWorkspace = () => setWorkspaceRevision((value) => value + 1);
  const { data, error, pending } = useSupportData(`${SUPPORT_API}/workspace`, workspaceRevision + (isAdmin ? 0 : revision));
  const matchedAgent = data?.agents.find(({ accountNumber }) => accountNumber === requestedAgent);
  const previousAgentLink = /^[1-9]\d{0,9}$/.test(requestedAgent) && Number(requestedAgent) <= 0xffffffff ? requestedAgent : '';
  const agent = isAdmin ? (matchedAgent ? String(matchedAgent.userId) : previousAgentLink) : '';
  const today = data?.today ?? supportDay();
  const performance = params.get('tab') === 'performance';
  if (isAdmin && params.get('tab') === 'agents') return <Navigate to="?view=roles" replace />;

  function selectTab(next) {
    const updated = new URLSearchParams(params);
    updated.set('view', 'support');
    if (next === 'performance') updated.set('tab', next);
    else updated.delete('tab');
    setParams(updated);
  }

  return (
    <section aria-labelledby="support-heading" className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <ApexPanelPageHeading id="support-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Support</ApexPanelPageHeading>
          <p className={MUTED}>Track conversations and tickets manually. Replies are sent from tawk.to.</p>
        </div>
        <button type="button" className={PRIMARY} aria-haspopup="dialog" disabled={!data} onClick={() => setInboxOpen(true)}>
          <Inbox aria-hidden="true" className="size-4" /> Support inbox
        </button>
      </header>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Support workspace views">
        <button type="button" className={performance ? BUTTON : PRIMARY} aria-pressed={!performance} onClick={() => selectTab('cases')}>Cases</button>
        <button type="button" className={performance ? PRIMARY : BUTTON} aria-pressed={performance} onClick={() => selectTab('performance')}>
          {isAdmin ? 'Performance' : 'My performance'}
        </button>
        {canRecover && <Link className={BUTTON} to="?view=recovery">Recovery</Link>}
      </div>
      {error && !(isAdmin && performance && !data) && <div className="space-y-2"><SupportError>{error.message}</SupportError>
        <button type="button" className={BUTTON} onClick={refreshWorkspace}>Retry support settings</button></div>}
      {!performance && !isAdmin && data?.agents[0] && <section className={`${CARD} space-y-2`} aria-label="My daily chat target">
        <h2 className="font-semibold">Today’s chat target</h2>
        <p className="text-xs text-slate-600 dark:text-zinc-400">{data.day} · Pakistan time</p>
        <AgentProgress agent={data.agents[0]} />
      </section>}
      {performance ? <SupportPerformancePanel key={agent} initialAgent={agent} isAdmin={isAdmin} agents={data?.agents ?? []} today={today}
        agentsPending={isAdmin && !data && pending} agentsError={isAdmin && !data ? error : null} onRetryAgents={refreshWorkspace} />
        : <SupportCasesPanel key={agent} initialAgent={agent} isAdmin={isAdmin} agents={data?.agents ?? []} today={today} revision={revision} onRefresh={refresh} />}
      {inboxOpen && data && <SupportInboxDialog isAdmin={isAdmin} connected={data.connected} onClose={() => setInboxOpen(false)} onSaved={refreshWorkspace} />}
    </section>
  );
}
