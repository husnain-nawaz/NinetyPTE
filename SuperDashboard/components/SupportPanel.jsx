import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Inbox } from 'lucide-react';
import { supportDay } from '../../backend/shared/supportWorkspace.js';
import SupportInboxDialog from './support/SupportInboxDialog';
import SupportCasesPanel from './support/SupportCasesPanel';
import SupportTeamPanel, { AgentProgress } from './support/SupportTeamPanel';
import { SupportError } from './support/SupportDialog';
import { BUTTON, CARD, MUTED, PRIMARY, SUPPORT_API, useSupportData } from './support/supportUi';

export default function SupportPanel({ isAdmin }) {
  const [params, setParams] = useSearchParams();
  const view = isAdmin && params.get('tab') === 'agents' ? 'agents' : 'cases';
  const [agent, setAgent] = useState('');
  const [day, setDay] = useState(supportDay);
  const [revision, setRevision] = useState(0);
  const [inboxOpen, setInboxOpen] = useState(false);
  const refresh = () => setRevision((value) => value + 1);
  const { data, error } = useSupportData(`${SUPPORT_API}/workspace?day=${day}`, revision);

  function setView(nextView) {
    const next = new URLSearchParams(params);
    if (nextView === 'agents') next.set('tab', 'agents');
    else next.delete('tab');
    if (next.toString() !== params.toString()) setParams(next);
  }

  function showCases(agentId = '') {
    setAgent(agentId);
    setView('cases');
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
      {!data && !error && <p role="status" className={MUTED}>Loading support workspace…</p>}
      {data && <>
        {isAdmin && <div className="flex flex-wrap gap-2" role="group" aria-label="Support workspace views">
          <button type="button" className={view === 'cases' ? PRIMARY : BUTTON} aria-pressed={view === 'cases'} onClick={() => showCases()}>Cases</button>
          <button type="button" className={view === 'agents' ? PRIMARY : BUTTON} aria-pressed={view === 'agents'} onClick={() => setView('agents')}>Agents</button>
        </div>}
        {!isAdmin && data.agents[0] && <section className={`${CARD} space-y-2`} aria-label="My daily chat target">
          <h2 className="font-semibold">Today’s chat target</h2>
          <p className="text-xs text-slate-600 dark:text-zinc-400">{data.day} · Pakistan time</p>
          <AgentProgress agent={data.agents[0]} />
        </section>}
        {view === 'agents' && isAdmin ? <SupportTeamPanel agents={data.agents} day={data.day} today={data.today} onDayChange={setDay}
          onRefresh={refresh} onViewCases={showCases} />
          : <SupportCasesPanel key={agent} initialAgent={agent} isAdmin={isAdmin} agents={data.agents} today={data.today} revision={revision} onRefresh={refresh} />}
        {inboxOpen && <SupportInboxDialog isAdmin={isAdmin} connected={data.connected} onClose={() => setInboxOpen(false)} onSaved={refresh} />}
      </>}
    </section>
  );
}
