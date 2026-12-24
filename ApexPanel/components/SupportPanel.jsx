import { useState } from 'react';
import { CyanBarsLoader } from '../../PTEDashboard/shared/CyanBarsLoader';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Inbox } from 'lucide-react';
import SupportInboxDialog from './support/SupportInboxDialog';
import SupportCasesPanel from './support/SupportCasesPanel';
import SupportPerformancePanel from './support/SupportPerformancePanel';
import { AgentProgress } from './support/SupportTeamPanel';
import { SupportError } from './support/SupportDialog';
import { BUTTON, CARD, MUTED, PRIMARY, SUPPORT_API, useSupportData } from './support/supportUi';

export default function SupportPanel({ isAdmin }) {
  const [params, setParams] = useSearchParams();
  const requestedAgent = params.get('agent') ?? '';
  const agent = isAdmin && /^\d+$/.test(requestedAgent) && Number(requestedAgent) > 0 && Number(requestedAgent) <= 0xffffffff
    ? requestedAgent : '';
  const [revision, setRevision] = useState(0);
  const [inboxOpen, setInboxOpen] = useState(false);
  const refresh = () => setRevision((value) => value + 1);
  const { data, error } = useSupportData(`${SUPPORT_API}/workspace`, revision);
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
          <h1 id="support-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Support</h1>
          <p className={MUTED}>Track conversations and tickets manually. Replies are sent from tawk.to.</p>
        </div>
        {data && <button type="button" className={PRIMARY} aria-haspopup="dialog" onClick={() => setInboxOpen(true)}>
          <Inbox aria-hidden="true" className="size-4" /> Support inbox
        </button>}
      </header>
      {error && <div className="space-y-2"><SupportError>{error.message}</SupportError><button type="button" className={BUTTON} onClick={refresh}>Retry</button></div>}
      {!data && !error && <CyanBarsLoader label="Loading support workspace" />}
      {data && <>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Support workspace views">
          <button type="button" className={performance ? BUTTON : PRIMARY} aria-pressed={!performance} onClick={() => selectTab('cases')}>Cases</button>
          <button type="button" className={performance ? PRIMARY : BUTTON} aria-pressed={performance} onClick={() => selectTab('performance')}>
            {isAdmin ? 'Performance' : 'My performance'}
          </button>
        </div>
        {!performance && !isAdmin && data.agents[0] && <section className={`${CARD} space-y-2`} aria-label="My daily chat target">
          <h2 className="font-semibold">Today’s chat target</h2>
          <p className="text-xs text-slate-600 dark:text-zinc-400">{data.day} · Pakistan time</p>
          <AgentProgress agent={data.agents[0]} />
        </section>}
        {performance ? <SupportPerformancePanel key={agent} initialAgent={agent} isAdmin={isAdmin} agents={data.agents} today={data.today} />
          : <SupportCasesPanel key={agent} initialAgent={agent} isAdmin={isAdmin} agents={data.agents} today={data.today} revision={revision} onRefresh={refresh} />}
        {inboxOpen && <SupportInboxDialog isAdmin={isAdmin} connected={data.connected} onClose={() => setInboxOpen(false)} onSaved={refresh} />}
      </>}
    </section>
  );
}
