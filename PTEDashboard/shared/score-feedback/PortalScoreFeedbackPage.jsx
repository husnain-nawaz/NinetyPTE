import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarDays, ChartNoAxesColumnIncreasing, ClipboardCheck, Headphones, Mic, PenLine, Target } from 'lucide-react';
import PTEDashboardHeader from '../PTEDashboardHeader';
import PTEDashboardTealFooter from '../PTEDashboardTealFooter';
import { usePortal } from '../portalContext';

const SKILLS = [
  {
    id: 'listening', name: 'Listening', Icon: Headphones,
    tone: 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950/45 dark:text-sky-200',
    bar: 'bg-sky-600 dark:bg-sky-400',
    practice: 'Write from Dictation', slug: 'write-from-dictation',
    advice: 'Write each sentence from memory, then check the missing words and endings against the transcript.',
  },
  {
    id: 'reading', name: 'Reading', Icon: BookOpen,
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/45 dark:text-emerald-200',
    bar: 'bg-emerald-600 dark:bg-emerald-400',
    practice: 'Re-order Paragraphs', slug: 'reorder-paragraphs',
    advice: 'Find the opening sentence and use pronouns and linking phrases to connect the remaining sentences.',
  },
  {
    id: 'speaking', name: 'Speaking', Icon: Mic,
    tone: 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/45 dark:text-amber-200',
    bar: 'bg-amber-600 dark:bg-amber-400',
    practice: 'Repeat Sentence', slug: 'repeat-sentence',
    advice: 'Listen for groups of words. Repeat the sentence at a steady pace and listen back for skipped phrases.',
  },
  {
    id: 'writing', name: 'Writing', Icon: PenLine,
    tone: 'border-indigo-200 bg-indigo-50 text-indigo-950 dark:border-indigo-900 dark:bg-indigo-950/45 dark:text-indigo-200',
    bar: 'bg-indigo-600 dark:bg-indigo-400',
    practice: 'Summarize Written Text', slug: 'summarize-written-text',
    advice: 'Identify the main claim before drafting, then check that your summary preserves the meaning and reads clearly.',
  },
];

const INPUT_CLASS = 'min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0d737a] dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100';
const SURFACE_CLASS = 'border border-slate-200 bg-white dark:border-slate-700 dark:bg-[#141b27]';
const LABEL_CLASS = 'text-sm font-bold text-slate-800 dark:text-slate-100';
const MIN_SCORE = 10;
const MAX_SCORE = 90;

function pteScore(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= MIN_SCORE && number <= MAX_SCORE ? number : null;
}

function dateFieldValue(date) {
  if (!Number.isFinite(date.getTime())) return '';
  const parts = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  return parts.map(part => String(part).padStart(2, '0')).join('-');
}

function scoreDraft(date, values) {
  return {
    date,
    scores: Object.fromEntries(SKILLS.map(({ id }) => [id, String(pteScore(values?.[id]) ?? '')])),
  };
}

function FeedbackSummary({ result, base, headingRef }) {
  const belowTarget = result.skills.filter(skill => skill.gap > 0);
  const examDate = new Date(result.date + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <section aria-labelledby="score-feedback-results" className={'overflow-hidden rounded-2xl shadow-sm ' + SURFACE_CLASS}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-5 dark:border-slate-700 dark:bg-slate-800/65 sm:px-7">
        <div>
          <h2 ref={headingRef} tabIndex={-1} id="score-feedback-results" className="scroll-mt-40 text-xl font-extrabold tracking-tight focus:outline-none">
            Your score breakdown
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            {belowTarget.length === 0
              ? 'All four skills meet your target of ' + result.target + '.'
              : belowTarget.length + ' of 4 skills are below your target of ' + result.target + '. Start with ' + belowTarget[0].name + '.'}
          </p>
        </div>
        <p className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
          <CalendarDays aria-hidden="true" className="size-4" /> {result.source === 'mock' ? 'Mock Test' : 'Real Exam'} · <time dateTime={result.date}>{examDate}</time>
        </p>
      </div>
      <ul className="divide-y divide-slate-200 px-5 dark:divide-slate-700 sm:px-7">
        {result.skills.map(({ id, name, Icon, tone, bar, practice, slug, advice, score, gap }) => (
          <li key={id} className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:items-center md:gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={'grid size-8 place-items-center rounded-lg border ' + tone}>
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <h3 className="font-bold">{name}</h3>
                <span className="ml-auto text-sm font-extrabold tabular-nums">{score} / {MAX_SCORE}</span>
              </div>
              <div className="relative mt-2 h-2 rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true">
                <div style={{ width: (score / MAX_SCORE * 100) + '%' }} className={'h-full rounded-full ' + bar} />
                <span style={{ left: (result.target / MAX_SCORE * 100) + '%' }} className="absolute -top-0.5 h-3 w-0.5 -translate-x-1/2 rounded-full bg-slate-900 ring-1 ring-white dark:bg-slate-100 dark:ring-slate-900" />
              </div>
            </div>
            <div>
              <p className={gap > 0 ? 'text-sm font-bold text-amber-800 dark:text-amber-200' : 'text-sm font-bold text-emerald-800 dark:text-emerald-200'}>
                {gap > 0 ? gap + (gap === 1 ? ' point' : ' points') + ' to target' : 'Target met'}
              </p>
              {gap > 0 && (
                <>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{advice}</p>
                  <Link
                    to={base + '/practice/' + id + '/' + slug}
                    className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-[#0d636c] hover:underline dark:text-teal-300"
                  >
                    Practice {practice} <ArrowRight aria-hidden="true" className="size-3.5" />
                  </Link>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ScoreFeedbackForm({ base, mock }) {
  const today = dateFieldValue(new Date());
  const [source, setSource] = useState(mock ? 'mock' : 'real');
  const [drafts, setDrafts] = useState(() => ({
    real: scoreDraft(today),
    mock: scoreDraft(mock?.completedAt ? dateFieldValue(new Date(mock.completedAt)) || today : today, mock),
  }));
  const [target, setTarget] = useState('69');
  const [result, setResult] = useState(null);
  const [validationError, setValidationError] = useState('');
  const headingRef = useRef(null);
  const draft = drafts[source];
  const isMock = source === 'mock';

  useEffect(() => {
    if (!result) return;
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ block: 'start' });
  }, [result]);

  function clearResult() {
    setResult(null);
    setValidationError('');
  }

  function updateDraft(update) {
    setDrafts(previous => ({ ...previous, [source]: update(previous[source]) }));
    clearResult();
  }

  function showFeedback(event) {
    event.preventDefault();
    const goal = pteScore(target);
    const skills = SKILLS.map(skill => ({ ...skill, score: pteScore(draft.scores[skill.id]) }));
    if (!draft.date || draft.date > today || goal === null || skills.some(skill => skill.score === null)) {
      setValidationError('Enter a date up to today, four skill scores and a target between 10 and 90.');
      return;
    }
    const ranked = skills.map(skill => ({ ...skill, gap: Math.max(0, goal - skill.score) }));
    ranked.sort((a, b) => b.gap - a.gap);
    setValidationError('');
    setResult({ source, date: draft.date, target: goal, skills: ranked });
  }

  return (
    <>
      <form onSubmit={showFeedback} aria-labelledby="score-form-heading" className={'overflow-hidden rounded-2xl shadow-sm ' + SURFACE_CLASS}>
        <div className="flex items-center gap-3 bg-[#163653] px-5 py-4 text-white sm:px-7">
          <ClipboardCheck aria-hidden="true" className="size-5 text-teal-200" />
          <h2 id="score-form-heading" className="text-base font-bold">Your scores</h2>
        </div>
        <div className="space-y-6 p-5 sm:p-7">
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,.72fr)]">
            <fieldset className="min-w-0 rounded-xl border border-slate-200 px-3.5 pb-3.5 pt-1 dark:border-slate-700">
              <legend className={'px-1.5 ' + LABEL_CLASS}>Exam category</legend>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                {[['real', 'Real Exam'], ['mock', 'Mock Test']].map(([id, label]) => (
                  <label key={id} className="cursor-pointer">
                    <input
                      className="peer sr-only"
                      type="radio"
                      name="examCategory"
                      value={id}
                      checked={source === id}
                      onChange={() => {
                        setSource(id);
                        clearResult();
                      }}
                    />
                    <span className="flex min-h-10 items-center justify-center rounded-lg px-1.5 py-2 text-center text-sm font-semibold text-slate-600 transition peer-checked:bg-white peer-checked:text-[#123a58] peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-[#0d737a] dark:text-slate-300 dark:peer-checked:bg-slate-700 dark:peer-checked:text-white">
                      {label}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="grid content-start gap-2 rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
              <span className={'flex items-center gap-2 ' + LABEL_CLASS}>
                <CalendarDays className="size-4 text-[#0d6371] dark:text-teal-300" aria-hidden="true" /> {isMock ? 'Mock test date' : 'Exam date'}
              </span>
              <input
                type="date"
                max={today}
                required
                name="examDate"
                className={INPUT_CLASS}
                value={draft.date}
                onChange={({ target: field }) => updateDraft(previous => ({ ...previous, date: field.value }))}
              />
            </label>

            <div className="rounded-xl border border-teal-200 bg-[#e7f4f2] p-3.5 dark:border-teal-800 dark:bg-teal-950/65">
              <label htmlFor="score-feedback-target" className={'flex items-center gap-2 ' + LABEL_CLASS}>
                <Target className="size-4 text-teal-800 dark:text-teal-300" aria-hidden="true" /> Target score
              </label>
              <div className="mt-2 flex items-center gap-3">
                <input
                  id="score-feedback-target"
                  name="targetScore"
                  type="number"
                  min={MIN_SCORE}
                  max={MAX_SCORE}
                  step={1}
                  required
                  aria-describedby="score-target-description"
                  className={INPUT_CLASS + ' max-w-24 font-extrabold tabular-nums'}
                  value={target}
                  onChange={({ target: field }) => {
                    setTarget(field.value);
                    clearResult();
                  }}
                />
                <span id="score-target-description" className="text-xs font-semibold leading-snug text-teal-900 dark:text-teal-100">Minimum per skill</span>
              </div>
            </div>
          </div>

          <fieldset className="min-w-0">
            <legend className={LABEL_CLASS}>Skill scores <span className="ml-1 font-normal text-slate-600 dark:text-slate-300">10–90</span></legend>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
              {SKILLS.map(({ id, name, Icon, tone }) => (
                <label key={id} className={'grid min-w-0 gap-2 rounded-xl border p-3 sm:p-4 ' + tone}>
                  <span className="flex items-center gap-2 text-sm font-bold">
                    <Icon aria-hidden="true" className="size-4 shrink-0" /> {name}
                  </span>
                  <input
                    name={id}
                    type="number"
                    min={MIN_SCORE}
                    max={MAX_SCORE}
                    step={1}
                    required
                    placeholder="—"
                    className={INPUT_CLASS + ' text-lg font-extrabold tabular-nums sm:text-xl'}
                    value={draft.scores[id]}
                    onChange={({ target: field }) => updateDraft(previous => ({ ...previous, scores: { ...previous.scores, [id]: field.value } }))}
                  />
                </label>
              ))}
            </div>
          </fieldset>

          {validationError && <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-300">{validationError}</p>}
          <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
            {isMock && (
              <Link to={base + '/mock-test/mock-test-result-list'} className="text-sm font-bold text-[#0d636c] hover:underline dark:text-teal-300">
                Find a mock report
              </Link>
            )}
            <button type="submit" className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0d616a] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#084b53] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0d737a]">
              Get feedback <ArrowRight aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      </form>
      {result && <FeedbackSummary result={result} base={base} headingRef={headingRef} />}
    </>
  );
}

export default function PortalScoreFeedbackPage({ track }) {
  const { portalMode, setPortalMode, portalDarkMode } = usePortal();
  const location = useLocation();
  const isCore = track === 'core';
  const base = isCore ? '/v1/core' : '/v1';

  useEffect(() => {
    if (portalMode !== track) setPortalMode(track);
  }, [portalMode, setPortalMode, track]);

  return (
    <div className={'flex min-h-screen flex-col ' + (portalDarkMode ? 'bg-[#0d121b] text-slate-100' : 'bg-[#f4f7fb] text-slate-900')}>
      <PTEDashboardHeader />
      <main className="mx-auto w-full max-w-[1160px] flex-1 space-y-5 px-4 py-6 sm:px-6 sm:py-9">
        <div className="flex items-start gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#dcefeb] text-[#0d636c] dark:bg-teal-950 dark:text-teal-200">
            <ChartNoAxesColumnIncreasing className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Score Feedback</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Compare your {isCore ? 'PTE Core' : 'PTE Academic or UKVI'} scores with your target and see which skills to practice first.
            </p>
          </div>
        </div>
        <ScoreFeedbackForm key={location.key} base={base} mock={location.state?.scoreFeedbackMock} />
      </main>
      <PTEDashboardTealFooter />
    </div>
  );
}
