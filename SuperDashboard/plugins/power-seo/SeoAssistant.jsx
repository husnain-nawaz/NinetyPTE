import { useMemo, useState } from 'react';
import {
  analyzeSerpEligibility, buildContentSuggestionsPrompt, buildMetaDescriptionPrompt, buildSerpPredictionPrompt, buildTitlePrompt,
  parseContentSuggestionsResponse, parseMetaDescriptionResponse, parseSerpPredictionResponse, parseTitleResponse,
} from '@power-seo/ai';
import { ChevronDown, FileDown, PenLine } from 'lucide-react';
import { SEO_LIMITS } from '../../../backend/shared/pageSeo.js';
import { schemaEntries } from './seoInspection';
import { downloadSeoFile } from './seoFiles';
import { BUTTON, CARD, INPUT, MUTED, PRIMARY } from './seoStyles';

const RECIPES = {
  title: { label: 'Title options', build: buildTitlePrompt, parse: parseTitleResponse, apply: 'title' },
  description: { label: 'Meta description', build: buildMetaDescriptionPrompt, parse: parseMetaDescriptionResponse, apply: 'description' },
  content: { label: 'Content improvements', build: buildContentSuggestionsPrompt, parse: parseContentSuggestionsResponse },
  serp: { label: 'Search appearance', build: buildSerpPredictionPrompt, parse: parseSerpPredictionResponse },
};

export default function SeoAssistant({ head, html, keyphrase, report, canEdit, onApply }) {
  const [recipe, setRecipe] = useState('title');
  const [response, setResponse] = useState('');
  const [parsed, setParsed] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const tool = RECIPES[recipe];
  const input = useMemo(() => ({
    title: head.title,
    content: (html || head.description).slice(0, 12000),
    focusKeyphrase: keyphrase,
    analysisResults: report.results.filter(({ status }) => status === 'poor' || status === 'ok').slice(0, 10).map(({ description }) => description).join('\n'),
    schema: schemaEntries(head.schema).map((value) => value['@type']).flat().filter((value) => typeof value === 'string'),
  }), [head.description, head.schema, head.title, html, keyphrase, report]);
  const prompt = tool.build(input);
  const text = `${prompt.system}\n\n${prompt.user}`;
  const opportunities = useMemo(() => html ? analyzeSerpEligibility(input) : [], [html, input]);

  function parse() {
    try {
      const output = tool.parse(response);
      const results = Array.isArray(output) ? output : [output];
      if (!results.length) throw new Error('No suggestions were found.');
      setParsed(results);
      setError('');
    } catch {
      setParsed(null);
      setError('Could not read the response. Paste the format requested in the prompt.');
    }
  }

  return (
    <details className={`${CARD} group space-y-4 p-4 sm:p-5`}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden"><span className="seo-section-label"><span className="seo-section-icon"><PenLine aria-hidden="true" /></span><span className="seo-section-title">SEO writing assistant</span></span><ChevronDown aria-hidden="true" className="seo-muted size-4 shrink-0 group-open:rotate-180" /></summary>
      <p className="seo-muted text-sm">Copy a prompt to your AI tool, then paste its response to review suggestions.</p>
      <label className="block max-w-xs text-sm font-semibold">Prompt type
        <select className={INPUT} value={recipe} onChange={(event) => { setRecipe(event.target.value); setResponse(''); setParsed(null); setError(''); setCopied(false); }}>
          {Object.entries(RECIPES).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <label className="block text-sm font-semibold">Generated prompt<textarea readOnly rows={6} className={`${INPUT} font-mono text-xs`} value={text} /></label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BUTTON} onClick={() => { navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => setCopied(false)); }}>{copied ? 'Copied' : 'Copy prompt'}</button>
            <button type="button" className={BUTTON} onClick={() => downloadSeoFile(`power-seo-${recipe}-prompt.txt`, text, 'text/plain')}><FileDown aria-hidden="true" className="size-4" /> Download</button>
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          <label className="block text-sm font-semibold">AI response
            <textarea className={INPUT} rows={6} value={response} maxLength={40000} onChange={(event) => { setResponse(event.target.value); setError(''); setParsed(null); }} />
          </label>
          <button type="button" className={PRIMARY} disabled={!response.trim()} onClick={parse}>Read suggestions</button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      {parsed && <ul className="space-y-2">{parsed.map((item, index) => {
        const suggestion = item.title || item.description || item.suggestion;
        return <li key={index} className="space-y-1 rounded-xl bg-slate-50 p-3 text-sm dark:bg-zinc-950">
          <p>{suggestion || `${item.feature} · ${item.met?.length ?? 0} signals met`}</p>
          {(item.reason || item.validationMessage) && <p className={MUTED}>{item.reason || item.validationMessage}</p>}
          {canEdit && tool.apply && typeof suggestion === 'string' && suggestion.trim() && (
            <button type="button" className={BUTTON} onClick={() => onApply(tool.apply, suggestion.trim().slice(0, SEO_LIMITS[tool.apply]))}>Apply to draft</button>
          )}
        </li>;
      })}</ul>}
      {opportunities.length > 0 && <details className="text-sm"><summary className="cursor-pointer font-semibold">Local search appearance signals</summary>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">{opportunities.map(({ feature, met, requirements }) => <li key={feature} className="rounded-lg bg-slate-50 p-2 dark:bg-zinc-950">{feature.replaceAll('-', ' ')} <span className="font-semibold">{met.length}/{requirements.length}</span></li>)}</ul>
        <p className={`${MUTED} mt-2`}>These are content signals. Search engines decide what appears.</p>
      </details>}
    </details>
  );
}
