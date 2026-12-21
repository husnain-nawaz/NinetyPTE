import { AlertCircle, CheckCircle2, CircleAlert, ScanSearch } from 'lucide-react';
import { BUTTON, CARD, INPUT, MUTED } from './seoStyles';

const STATUS = {
  good: { label: 'Passed', color: 'text-teal-800 dark:text-teal-300', Icon: CheckCircle2 },
  ok: { label: 'Review', color: 'text-amber-800 dark:text-amber-300', Icon: CircleAlert },
  poor: { label: 'Needs work', color: 'text-rose-700 dark:text-rose-300', Icon: AlertCircle },
};

function Checks({ items }) {
  return (
    <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
      {items.map(({ id, title, description, status }, index) => {
        const { Icon, label, color } = STATUS[status];
        return (
          <li key={`${id}-${index}`} className="flex items-start gap-3 py-3">
            <Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${color}`} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-sm font-semibold">{title}</span>
                <span className={`text-xs font-semibold ${color}`}>{label}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">{description}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function SeoAudit({ report, state, error, onRun, canRun, canEdit, keyphrase, onKeyphrase }) {
  const [poor, review, passed] = ['poor', 'ok', 'good'].map((status) => report.results.filter((check) => check.status === status));
  const score = report.score;
  const ring = score >= 80 ? '#0f766e' : score >= 60 ? '#b45309' : '#be123c';
  return (
    <section aria-labelledby="seo-audit-title" className={`${CARD} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="seo-audit-title" className="text-base font-extrabold tracking-tight">On-page audit</h2>
          <p className={MUTED}>{state === 'ready' ? 'Content and current SEO settings' : 'Metadata checks'}</p>
        </div>
        {canRun && <button type="button" onClick={onRun} disabled={state === 'loading'} className={BUTTON}><ScanSearch aria-hidden="true" className="size-4" /> {state === 'loading' ? 'Analyzing…' : 'Run audit'}</button>}
      </div>
      {!canEdit && (
        <label className="mt-3 block max-w-sm text-sm font-semibold">Audit focus keyphrase
          <input value={keyphrase} onChange={(event) => onKeyphrase(event.target.value)} maxLength={160} className={INPUT} />
        </label>
      )}
      {error && <p role="status" className="mt-3 text-sm text-amber-800 dark:text-amber-300">{error} The report covers metadata.</p>}
      {!canRun && <p className={`${MUTED} mt-3`}>Page content checks require a published page or access to its draft.</p>}
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(13rem,0.32fr)_minmax(0,1fr)]">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
          <div className="flex items-center gap-3">
            <div role="img" aria-label={`SEO score ${score} out of 100`} className="grid size-16 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(${ring} ${score}%, transparent ${score}%)` }}>
              <div aria-hidden="true" className="grid size-[3.35rem] place-content-center rounded-full bg-slate-50 text-center dark:bg-zinc-950">
                <span className="text-lg leading-none font-black tabular-nums">{score}</span>
                <span className="text-[10px] text-slate-600 dark:text-zinc-400">/100</span>
              </div>
            </div>
            <span className="text-sm font-bold">SEO score</span>
          </div>
          <dl className="mt-3 space-y-1.5 text-xs">
            <div className="flex justify-between gap-2"><dt>Needs work</dt><dd className="font-bold text-rose-700 dark:text-rose-300">{poor.length}</dd></div>
            <div className="flex justify-between gap-2"><dt>Review</dt><dd className="font-bold text-amber-800 dark:text-amber-300">{review.length}</dd></div>
            <div className="flex justify-between gap-2"><dt>Passed</dt><dd className="font-bold text-teal-800 dark:text-teal-300">{passed.length}</dd></div>
          </dl>
        </div>
        <div className="min-w-0">
          {poor.length + review.length ? <Checks items={[...poor, ...review]} /> : <p className={MUTED}>All applicable checks passed.</p>}
          {passed.length > 0 && <details className="mt-1 border-t border-slate-100 pt-2 dark:border-zinc-800"><summary className="cursor-pointer py-1 text-sm font-semibold">Passed checks ({passed.length})</summary><Checks items={passed} /></details>}
        </div>
      </div>
    </section>
  );
}
