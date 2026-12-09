import { useMemo, useState } from 'react';
import { usePuck } from '@puckeditor/core';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Sparkles,
  Upload,
} from 'lucide-react';
import { countPuckBlocks, normalizePuckContent } from '../../../backend/shared/puckContent.js';

function newBlockId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

const STARTER_TEMPLATES = [
  {
    id: 'pte-landing',
    title: 'PTE Landing Stack',
    description: 'Hero banner, stats bar, 3-column features, and CTA banner.',
    buildBlocks: () => [
      {
        type: 'Hero',
        props: {
          id: newBlockId('Hero'),
          eyebrow: 'AI-Powered PTE Preparation',
          title: 'Master PTE Academic & Core with Instant AI Scoring',
          subtitle: 'Train daily with realistic speaking, writing, reading, and listening feedback designed to push you past 79+.',
          primaryLabel: 'Start Free Practice',
          primaryUrl: '/signup',
          secondaryLabel: 'Explore Mock Tests',
          secondaryUrl: '/mock-tests',
          imageUrl: '',
          imageAlt: '',
          layout: 'centered',
          theme: 'ocean',
          accentColor: '#0e7490',
        },
      },
      {
        type: 'StatsBar',
        props: {
          id: newBlockId('StatsBar'),
          surface: 'light',
          items: [
            { value: '15,000+', label: 'Exam Questions', sublabel: 'Updated weekly' },
            { value: '0-90', label: 'Official Scoring Scale', sublabel: 'AI examiner rubrics' },
            { value: '24/7', label: 'Practice Access', sublabel: 'Web & Mobile ready' },
          ],
        },
      },
      {
        type: 'FeatureGrid',
        props: {
          id: newBlockId('FeatureGrid'),
          heading: 'Everything You Need in One Place',
          columns: '3',
          items: [
            { badge: 'Speaking', title: 'Pronunciation & Fluency', description: 'See word-by-word accuracy and instant pacing analysis.', linkLabel: 'Try Speaking', linkUrl: '/pte-speaking-practice' },
            { badge: 'Writing', title: 'Essay & Summary Grader', description: 'Grammar, spelling, vocabulary, and template detection.', linkLabel: 'Try Writing', linkUrl: '/pte-writing-practice' },
            { badge: 'Mock Tests', title: 'Full Exam Simulation', description: 'Experience authentic section timers before your real test.', linkLabel: 'Take Mock', linkUrl: '/mock-tests' },
          ],
        },
      },
      {
        type: 'CTABanner',
        props: {
          id: newBlockId('CTABanner'),
          title: 'Ready to Hit Your Target PTE Score?',
          description: 'Join thousands of test-takers training smarter every day.',
          buttonLabel: 'Create Free Account',
          buttonUrl: '/signup',
          secondaryLabel: 'View Plans',
          secondaryUrl: '/pricing',
          theme: 'indigo',
        },
      },
    ],
  },
  {
    id: 'pricing-faq',
    title: 'Pricing & FAQ Section',
    description: 'Two study plan tiers paired with an interactive FAQ accordion.',
    buildBlocks: () => [
      {
        type: 'PricingCards',
        props: {
          id: newBlockId('PricingCards'),
          heading: 'Choose Your Study Plan',
          items: [
            {
              name: 'Free Starter',
              price: '$0',
              period: '/month',
              badge: '',
              highlighted: false,
              featuresText: 'Daily AI Evaluation Quota\nCore Templates & Vocab\nPractice History',
              ctaLabel: 'Start Free',
              ctaUrl: '/signup',
            },
            {
              name: 'Premium Unlimited',
              price: '$29',
              period: '/month',
              badge: 'Most Popular',
              highlighted: true,
              featuresText: 'Unlimited Gemini AI Evaluations\nAll Full & Sectional Mocks\nPriority Support & Strategy Videos',
              ctaLabel: 'Upgrade to Pro',
              ctaUrl: '/pricing',
            },
          ],
        },
      },
      {
        type: 'FAQAccordion',
        props: {
          id: newBlockId('FAQAccordion'),
          heading: 'Questions About Plans',
          allowMultiple: false,
          items: [
            { question: 'Can I cancel anytime?', answer: 'Yes, you remain in complete control of your subscription plan.' },
            { question: 'Does Premium cover both Academic and Core?', answer: 'Yes — full access to PTE Academic, UKVI, and PTE Core practice banks.' },
          ],
        },
      },
    ],
  },
  {
    id: 'two-col-guide',
    title: '2-Column Study Guide (Slots)',
    description: 'Section container with 2-column slot layout prefilled with Cards.',
    buildBlocks: () => [
      {
        type: 'Section',
        props: {
          id: newBlockId('Section'),
          anchorId: 'study-guide',
          background: 'subtle',
          customBg: '',
          maxWidth: 'inherit',
          padding: 'md',
          rounded: true,
          content: [
            {
              type: 'Heading',
              props: { id: newBlockId('Heading'), eyebrow: 'Step-by-Step Guide', text: 'How to Prepare in 14 Days', level: 'h2', align: 'left', color: '' },
            },
            {
              type: 'Columns',
              props: {
                id: newBlockId('Columns'),
                columns: '2',
                layout: 'equal',
                gap: 'md',
                verticalAlign: 'stretch',
                col1: [
                  {
                    type: 'Card',
                    props: {
                      id: newBlockId('Card'),
                      badge: 'Week 1',
                      title: 'Diagnostic & Fluency Foundation',
                      description: 'Focus on Read Aloud pacing, Repeat Sentence accuracy, and core essay structures.',
                      variant: 'elevated',
                      accent: '#0e7490',
                      footer: [],
                    },
                  },
                ],
                col2: [
                  {
                    type: 'Card',
                    props: {
                      id: newBlockId('Card'),
                      badge: 'Week 2',
                      title: 'Timed Mocks & Weak Area Drills',
                      description: 'Review your lowest-scoring question types using community answers and AI scoring.',
                      variant: 'elevated',
                      accent: '#4f46e5',
                      footer: [],
                    },
                  },
                ],
                col3: [],
                col4: [],
              },
            },
          ],
        },
      },
    ],
  },
];

function collectHeadingsAndStats(data) {
  const headings = [];
  let blockCount = 0;
  let wordCount = 0;

  const extractHtmlHeadings = (html, itemId) => {
    const matches = String(html || '').matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi);
    for (const m of matches) {
      const text = m[2].replace(/<[^>]+>/g, '').trim();
      if (text) headings.push({ level: Number(m[1]), text, id: itemId, source: 'RichText' });
    }
    const plain = String(html || '').replace(/<[^>]+>/g, ' ').trim();
    if (plain) wordCount += plain.split(/\s+/).length;
  };

  const walk = (items) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      blockCount += 1;
      const id = item.props?.id;
      const p = item.props || {};

      if (item.type === 'Heading' && p.text) {
        const lvl = Number(String(p.level || 'h2').replace('h', '')) || 2;
        headings.push({ level: lvl, text: p.text, id, source: 'Heading' });
      } else if (item.type === 'Hero' && p.title) {
        headings.push({ level: 1, text: p.title, id, source: 'Hero' });
      } else if ((item.type === 'CTABanner' || item.type === 'FeatureGrid' || item.type === 'FAQAccordion' || item.type === 'Testimonials' || item.type === 'PricingCards') && (p.heading || p.title)) {
        headings.push({ level: 2, text: p.heading || p.title, id, source: item.type });
      } else if (item.type === 'RichText') {
        extractHtmlHeadings(p.html, id);
      } else if (item.type === 'Paragraph' && p.text) {
        wordCount += String(p.text).trim().split(/\s+/).filter(Boolean).length;
      }

      for (const val of Object.values(p)) {
        if (Array.isArray(val) && val.some((sub) => sub && typeof sub === 'object' && sub.type)) {
          walk(val);
        }
      }
    }
  };

  walk(data?.content);
  if (data?.zones && typeof data.zones === 'object') {
    for (const list of Object.values(data.zones)) walk(list);
  }

  return { headings, blockCount, wordCount };
}

export function TemplatesPluginPanel() {
  const { appState, dispatch } = usePuck();
  const [appliedNote, setAppliedNote] = useState('');

  const applyTemplate = (template, mode) => {
    const newBlocks = template.buildBlocks();
    const current = appState.data || { root: { props: {} }, content: [] };
    const nextData = {
      ...current,
      content: mode === 'replace' ? newBlocks : [...(current.content || []), ...newBlocks],
    };
    dispatch({ type: 'setData', data: nextData });
    setAppliedNote(`${mode === 'replace' ? 'Loaded' : 'Appended'} "${template.title}"`);
    setTimeout(() => setAppliedNote(''), 2500);
  };

  return (
    <div className="space-y-3 p-3 text-slate-800">
      <div className="space-y-1">
        <p className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase">
          <Sparkles className="size-3.5 text-cyan-700" />
          <span>Ready Section Presets</span>
        </p>
        <p className="text-xs leading-relaxed text-slate-500">
          Append a prebuilt section below existing blocks or replace the current canvas.
        </p>
      </div>

      {appliedNote && (
        <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="size-3.5 shrink-0" />
          <span>{appliedNote}</span>
        </p>
      )}

      <div className="space-y-2.5">
        {STARTER_TEMPLATES.map((tpl) => (
          <div key={tpl.id} className="space-y-2 rounded-xl border border-[var(--puck-color-border)] bg-[var(--puck-color-surface)] p-3 shadow-2xs">
            <p className="text-xs font-extrabold text-slate-900">{tpl.title}</p>
            <p className="text-[11px] leading-snug text-slate-500">{tpl.description}</p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => applyTemplate(tpl, 'append')}
                className="flex-1 cursor-pointer rounded-lg bg-[var(--puck-color-interactive)] px-2.5 py-1.5 text-[11px] font-bold text-[color:var(--puck-button-primary-color-text,white)] hover:bg-[var(--puck-color-interactive-hover)]"
              >
                + Append
              </button>
              <button
                type="button"
                onClick={() => applyTemplate(tpl, 'replace')}
                className="cursor-pointer rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                Replace
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HeadingAuditPluginPanel() {
  const { appState, getSelectorForId, dispatch } = usePuck();
  const { headings, blockCount, wordCount } = useMemo(
    () => collectHeadingsAndStats(appState.data),
    [appState.data]
  );

  const issues = useMemo(() => {
    const warnings = [];
    const h1Count = headings.filter((h) => h.level === 1).length;
    if (headings.length && h1Count === 0) {
      warnings.push('No H1 heading found on this page.');
    }
    if (h1Count > 1) {
      warnings.push(`Multiple H1 headings (${h1Count}) detected — prefer a single H1.`);
    }
    for (let i = 1; i < headings.length; i += 1) {
      if (headings[i].level - headings[i - 1].level > 1) {
        warnings.push(`Skipped level: H${headings[i - 1].level} jumps directly to H${headings[i].level}.`);
        break;
      }
    }
    return warnings;
  }, [headings]);

  const focusBlock = (id) => {
    if (!id) return;
    const selector = getSelectorForId(id);
    if (selector) {
      dispatch({ type: 'setUi', ui: { itemSelector: selector } });
    }
  };

  return (
    <div className="space-y-3 p-3 text-slate-800">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-[var(--puck-color-border)] bg-[var(--puck-color-surface-muted)] p-2.5">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Total Blocks</p>
          <p className="text-lg font-black text-slate-900">{blockCount}</p>
        </div>
        <div className="rounded-lg border border-[var(--puck-color-border)] bg-[var(--puck-color-surface-muted)] p-2.5">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Words</p>
          <p className="text-lg font-black text-slate-900">{wordCount}</p>
        </div>
      </div>

      {issues.length > 0 ? (
        <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-900 dark:text-amber-200">
          {issues.map((msg, i) => (
            <p key={i} className="flex items-start gap-1.5 font-medium">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <span>{msg}</span>
            </p>
          ))}
        </div>
      ) : (
        <p className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:text-emerald-300">
          <CheckCircle2 className="size-3.5 shrink-0" />
          <span>Heading hierarchy looks healthy.</span>
        </p>
      )}

      <div className="space-y-1">
        <p className="text-[11px] font-bold text-slate-500 uppercase">Document Headings</p>
        {headings.length === 0 ? (
          <p className="py-3 text-xs text-slate-500">Add a Heading, Hero, or RichText block to inspect SEO structure.</p>
        ) : (
          <div className="space-y-1">
            {headings.map((h, idx) => (
              <button
                key={`${h.id || 'h'}-${idx}`}
                type="button"
                onClick={() => focusBlock(h.id)}
                style={{ paddingLeft: `${8 + (h.level - 1) * 10}px` }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-2 text-left text-xs hover:bg-slate-100"
              >
                <span className="rounded bg-[var(--puck-color-interactive-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[color:var(--puck-color-text)]">
                  H{h.level}
                </span>
                <span className="truncate font-medium text-slate-800">{h.text}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function JsonToolsPluginPanel() {
  const { appState, dispatch } = usePuck();
  const [importText, setImportText] = useState('');
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState(null);

  const formattedJson = useMemo(() => JSON.stringify(appState.data, null, 2), [appState.data]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(formattedJson).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };

  const handleDownload = () => {
    const blob = new Blob([formattedJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `puck-page-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImport = () => {
    try {
      const raw = JSON.parse(importText);
      const normalized = normalizePuckContent(raw);
      if (!normalized) {
        setStatus({ error: true, message: 'Invalid Puck page schema or unsafe links detected.' });
        return;
      }
      dispatch({ type: 'setData', data: normalized });
      setStatus({ error: false, message: `Imported ${countPuckBlocks(normalized)} blocks into canvas.` });
    } catch {
      setStatus({ error: true, message: 'JSON syntax error — check braces and quotes.' });
    }
  };

  return (
    <div className="space-y-3 p-3 text-slate-800">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase">
          <FileText className="size-3.5" />
          <span>Export / Import JSON</span>
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold hover:bg-slate-50"
          >
            {copied ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold hover:bg-slate-50"
          >
            <Download className="size-3" />
            <span>Save</span>
          </button>
        </div>
      </div>

      <textarea
        readOnly
        rows={6}
        value={formattedJson}
        aria-label="Current Puck page JSON"
        className="w-full rounded-lg border border-[var(--puck-color-border)] bg-[var(--puck-color-surface-muted)] p-2 font-mono text-[11px] text-[color:var(--puck-color-text)] focus:outline-none dark:bg-[var(--puck-color-surface-subtle)]"
      />

      <div className="space-y-1.5 border-t border-slate-200 pt-2.5">
        <label className="block text-[11px] font-bold text-slate-600 uppercase">Import Page JSON</label>
        <textarea
          rows={4}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder='Paste exported Puck JSON here ({"root":..., "content":[...]})'
          className="w-full rounded-lg border border-[var(--puck-color-border)] bg-[var(--puck-color-surface)] p-2 font-mono text-[11px] text-[color:var(--puck-color-text)] focus:border-[var(--puck-color-focus-ring)] focus:outline-none dark:bg-[var(--puck-color-surface-subtle)]"
        />
        <button
          type="button"
          disabled={!importText.trim()}
          onClick={handleImport}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
        >
          <Upload className="size-3.5" />
          <span>Load JSON into Editor</span>
        </button>
        {status && (
          <p className={`text-xs font-medium ${status.error ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-300'}`}>
            {status.message}
          </p>
        )}
      </div>
    </div>
  );
}
