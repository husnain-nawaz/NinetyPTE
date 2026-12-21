import { useState } from 'react';
import { AlertCircle, ArrowDown, CheckCircle2, CircleAlert, Download, ScanSearch } from 'lucide-react';
import { BUTTON, CARD, INPUT, MUTED, TAB } from './seoStyles';
import { downloadSeoFile } from './seoFiles';

const STATUS = {
  good: { label: 'Passed', color: 'text-teal-800 dark:text-teal-300', Icon: CheckCircle2 },
  ok: { label: 'Review', color: 'text-amber-800 dark:text-amber-300', Icon: CircleAlert },
  poor: { label: 'Needs work', color: 'text-rose-700 dark:text-rose-300', Icon: AlertCircle },
  na: { label: 'Not applicable', color: 'text-slate-500 dark:text-zinc-400', Icon: CircleAlert },
};
const SEVERITY = { pass: 'good', info: 'na', warning: 'ok', error: 'poor' };
const GROUPS = [
  ['onpage', 'On-page'], ['intent', 'Search intent'], ['readability', 'Readability'],
  ['eeat', 'E-E-A-T'], ['aeo', 'Answer engines'], ['images', 'Images'], ['technical', 'Technical'],
];
const READING_IDS = new Set(['paragraph-length', 'sentence-length', 'subheading-distribution', 'transition-words', 'word-complexity', 'inclusive-language']);

function groupOf(id) {
  for (const group of ['intent', 'eeat', 'aeo']) if (id.startsWith(`${group}-`)) return group;
  if (id.startsWith('image-')) return 'images';
  return READING_IDS.has(id) ? 'readability' : 'onpage';
}

function CheckList({ items }) {
  return (
    <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
      {items.map(({ id, title, description, status }, index) => {
        const { Icon, label, color } = STATUS[status];
        return (
          <li key={`${id}-${index}`} className="flex items-start gap-3 py-3">
            <Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${color}`} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-sm font-semibold">{title}</span><span className={`text-xs font-semibold ${color}`}>{label}</span>
              </div>
              <p className="mt-1 break-words text-xs leading-relaxed text-slate-600 dark:text-zinc-400">{description}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Metrics({ items }) {
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="seo-subtle seo-divider rounded-xl border p-3">
          <dt className="seo-muted text-xs">{label}</dt><dd className="mt-1 text-sm font-bold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SeoHealth({ report, state, onReview }) {
  const { score, results } = report;
  const issues = results.filter(({ status }) => status === 'poor' || status === 'ok').length;
  const tone = score >= 80 ? 'good' : score >= 60 ? 'review' : 'poor';
  return (
    <section aria-label="Page health" className={`${CARD} flex flex-wrap items-center justify-between gap-3 px-4 py-3.5`}>
      <div className="flex min-w-0 items-center gap-3">
        <div role="img" aria-label={`SEO score ${score} of 100`} className="seo-score-ring" data-score-tone={tone} style={{ '--seo-score': `${score}%` }}>
          <span aria-hidden="true" className="text-base font-extrabold tabular-nums">{score}</span>
        </div>
        <div>
          <h2 className="text-sm font-bold">{state === 'ready' ? 'Page health' : 'Metadata score'}</h2>
          <p className="seo-muted text-xs">{state === 'loading' ? 'Checking page content…' : `${issues} ${issues === 1 ? 'item' : 'items'} to review`}</p>
        </div>
      </div>
      <button type="button" className={`${BUTTON} text-xs`} onClick={onReview}>View audit<ArrowDown aria-hidden="true" className="size-3.5" /></button>
    </section>
  );
}

export default function SeoAudit({ report, inspection, state, error, onRun, canRun, canEdit, keyphrase, onKeyphrase, headingRef }) {
  const [group, setGroup] = useState('onpage');
  const [filter, setFilter] = useState('issues');
  const [limit, setLimit] = useState(12);
  const { results, readability, keywordCoverage, intent } = report;
  const counts = ['poor', 'ok', 'good', 'na'].map((status) => results.filter((check) => check.status === status).length);
  const checks = results.filter(({ id }) => groupOf(id) === group);
  if (group === 'readability' && readability) checks.push(...readability.results);
  if (group === 'technical' && inspection) checks.push(...inspection.technical.rules.map((rule) => ({ ...rule, status: SEVERITY[rule.severity] })));
  if (group === 'images' && inspection) {
    checks.push(...[...inspection.alt.issues, ...inspection.loading.issues].map((issue) => ({ ...issue, status: SEVERITY[issue.severity] })));
    checks.push(...inspection.formats.results.filter(({ recommendation }) => recommendation).map(({ src, recommendation }) => (
      { id: src, title: 'Image format', description: `${src} — ${recommendation}`, status: 'ok' }
    )));
  }
  const visible = checks.filter(({ status }) => filter === 'all' || (filter === 'issues' ? status === 'poor' || status === 'ok' : status === filter));

  return (
    <section aria-labelledby="seo-audit-title" className={`${CARD} space-y-4 p-4 sm:p-5`}>
      <div className="seo-section-header">
        <div className="seo-section-label"><span className="seo-section-icon"><ScanSearch aria-hidden="true" /></span><div><h2 id="seo-audit-title" ref={headingRef} tabIndex={-1} className="seo-section-title seo-audit-target">Advanced page audit</h2>
          <p className="seo-muted mt-0.5 text-xs">{state === 'ready' ? `${results.length} Power SEO content checks` : 'Metadata checks'}</p></div></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={BUTTON} onClick={() => downloadSeoFile('power-seo-page-audit.json', JSON.stringify({ ...report, ...inspection }, null, 2), 'application/json')}><Download aria-hidden="true" className="size-4" /> Export report</button>
          {canRun && <button type="button" onClick={onRun} disabled={state === 'loading'} className={BUTTON}><ScanSearch aria-hidden="true" className="size-4" /> {state === 'loading' ? 'Analyzing…' : 'Run audit'}</button>}
        </div>
      </div>
      {!canEdit && <label className="block max-w-sm text-sm font-semibold">Audit focus keyphrase<input value={keyphrase} onChange={(event) => onKeyphrase(event.target.value)} maxLength={160} className={INPUT} /></label>}
      {error && <p role="status" className="text-sm text-amber-800 dark:text-amber-300">{error} The report covers metadata.</p>}
      {!canRun && <p className={MUTED}>Page content checks require a published page or access to its draft.</p>}
      <dl className="seo-subtle seo-divider grid grid-cols-2 gap-2 rounded-xl border p-2 sm:grid-cols-4">
        {['poor', 'ok', 'good', 'na'].map((status, index) => {
          const { color, Icon, label } = STATUS[status];
          return <div key={status} className="flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 sm:px-2"><Icon aria-hidden="true" className={`size-4 shrink-0 ${color}`} /><dt className="seo-muted flex-1 text-xs">{label}</dt><dd className={`text-sm font-bold tabular-nums ${color}`}>{counts[index]}</dd></div>;
        })}
      </dl>
      <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Audit category" className="flex flex-wrap gap-1.5">
              {GROUPS.map(([id, label]) => <button key={id} type="button" aria-pressed={group === id} onClick={() => { setGroup(id); setLimit(12); }} className={TAB}>{label}</button>)}
            </div>
            <label className="seo-muted flex w-fit items-center gap-2 text-xs font-semibold">Show
              <select className="seo-input px-2.5 py-1.5 text-xs" value={filter} onChange={(event) => { setFilter(event.target.value); setLimit(12); }}>
                <option value="issues">Issues</option><option value="all">All checks</option><option value="good">Passed</option><option value="na">Not applicable</option>
              </select>
            </label>
          </div>
          {group === 'onpage' && keywordCoverage.length > 0 && (
            <Metrics items={keywordCoverage.map(({ keyword, count, density }) => [keyword, `${count} mentions · ${density.toFixed(2)}%`])} />
          )}
          {group === 'intent' && intent && <Metrics items={[
            ['Detected intent', intent.primary], ['Confidence', `${Math.round(intent.confidence * 100)}%`], ['Subtype', intent.subType],
          ]} />}
          {group === 'readability' && readability && <Metrics items={[
            ['Words', readability.words], ['Sentences', readability.sentences], ['Paragraphs', readability.paragraphs],
            ['Flesch reading ease', readability.fleschReadingEase.toFixed(1)], ['Flesch-Kincaid grade', readability.fleschKincaidGrade.toFixed(1)],
            ['Gunning Fog', readability.fog.toFixed(1)], ['Coleman-Liau', readability.colemanLiau.toFixed(1)], ['Automated readability', readability.ari.toFixed(1)],
            ['Passive voice', `${readability.passiveVoicePercentage.toFixed(1)}%`],
          ]} />}
          {group === 'technical' && inspection && <Metrics items={Object.entries(inspection.technical.categories).map(([category, detail]) => [category[0].toUpperCase() + category.slice(1), `${detail.score}/100`])} />}
          {group === 'images' && inspection && <Metrics items={[
            ['Images', inspection.alt.totalImages], ['Modern formats', inspection.formats.modernFormatCount], ['Loading findings', inspection.loading.issues.length],
          ]} />}
          {group === 'aeo' && <p className={MUTED}>These checks estimate whether answers are easy to extract and cite.</p>}
          {visible.length ? <CheckList items={visible.slice(0, limit)} /> : <p className={MUTED}>No checks match this view.</p>}
          {visible.length > limit && <button type="button" className={BUTTON} onClick={() => setLimit((value) => value + 12)}>Show more ({visible.length - limit})</button>}
      </div>
    </section>
  );
}
