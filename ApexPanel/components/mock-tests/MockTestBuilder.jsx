import { useEffect, useRef, useState } from 'react';
import { ClipboardList, Save, Shuffle, X } from 'lucide-react';
import { QUESTION_TRACK_LABELS } from '../../../backend/shared/practiceTasksMeta.js';
import { getMockTestPlan, MOCK_DIFFICULTY_LABELS, MOCK_DIFFICULTY_MIXES } from '../../../backend/shared/mockTestPlans.js';
import { getQuestionReference } from '../../../backend/shared/questionReference.js';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { apiRequest } from '../../services/adminApiRequest';
import { actionButton, field, iconButton, panel, primaryButton, SelectFilter } from './mockTestControls';

const endpoint = '/api/mock-tests/drafts';
const formInitial = { track: 'core', difficulty: 'medium', title: '' };
const subtle = 'text-xs text-slate-600 dark:text-zinc-400';
const difficultyTone = {
  easy: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
  medium: 'bg-amber-500/10 text-amber-900 dark:text-amber-300',
  hard: 'bg-rose-500/10 text-rose-800 dark:text-rose-300',
};

function questionIds(test) {
  return test?.sections.flatMap(({ tasks }) => tasks.flatMap(({ questions }) => questions.map(({ id }) => id))) ?? [];
}

function QuestionMix({ counts, percentages = false }) {
  return (
    <dl className="flex flex-wrap gap-2 text-xs font-semibold tabular-nums">
      {Object.entries(MOCK_DIFFICULTY_LABELS).map(([level, label]) => (
        <div key={level} className={`flex gap-1.5 rounded-full px-2.5 py-1 ${difficultyTone[level]}`}>
          <dt>{label}</dt><dd>{counts[level]}{percentages && '%'}</dd>
        </div>
      ))}
    </dl>
  );
}

function QuestionReview({ draft }) {
  const groups = draft.sections.flatMap(({ tasks }) => tasks);
  const counts = { easy: 0, medium: 0, hard: 0 };
  for (const { questions } of groups) {
    for (const { difficulty } of questions) counts[difficulty] += 1;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-bold">{draft.questionCount} selected questions</h3>
        <QuestionMix counts={counts} />
      </div>
      {draft.sections.map(({ skill, label, questionCount, tasks }) => (
        <details key={skill} className="rounded-xl border border-slate-200 dark:border-zinc-700">
          <summary className="min-h-11 cursor-pointer px-3 py-3 text-sm font-semibold">{label} <span className={subtle}>· {questionCount} questions</span></summary>
          <div className="divide-y divide-slate-100 border-t border-slate-200 px-3 dark:divide-zinc-800 dark:border-zinc-700">
            {tasks.map(({ taskSlug, title, questions }) => (
              <div key={taskSlug} className="py-2.5">
                <h4 className="text-xs font-bold">{title}</h4>
                <ul className="mt-1">
                  {questions.map((question) => {
                    const { id, title, difficulty, questionCode } = question;
                    const params = new URLSearchParams({ view: 'questions', track: draft.track, skill, task: taskSlug, questionCode });
                    return (
                      <li key={id} className="flex min-w-0 items-center justify-between gap-2 py-0.5 text-xs">
                        <a href={`/apexpanel?${params}`} target="_blank" rel="noopener"
                          className="flex min-h-11 min-w-0 items-center gap-2 break-words text-cyan-800 hover:underline dark:text-cyan-300">
                          <span className="shrink-0 tabular-nums">{getQuestionReference({ id, skill, taskSlug })}</span>
                          <span className="[overflow-wrap:anywhere]">{title}</span>
                        </a>
                        <span className={`shrink-0 rounded-full px-2 py-1 ${difficultyTone[difficulty]}`}>{MOCK_DIFFICULTY_LABELS[difficulty]}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

export default function MockTestBuilder({ mode, code, onClose, onSaved }) {
  const heading = useRef(null);
  const [form, setForm] = useState(formInitial);
  const [preview, setPreview] = useState(null);
  const [saved, setSaved] = useState(null);
  const [operation, setOperation] = useState(code ? 'load' : '');
  const [retry, setRetry] = useState(0);
  const [issue, setIssue] = useState(null);
  const [confirmSave, setConfirmSave] = useState(false);
  const plan = getMockTestPlan(form.track, mode);
  const matchingPreview = preview?.track === form.track && preview.difficulty === form.difficulty;
  const saving = operation === 'save';
  const generating = operation === 'generate';
  const loadFailed = code && !saved && operation !== 'load';
  const saveEnabled = matchingPreview && Boolean(form.title.trim()) && (!saved || preview !== saved || saved.title !== form.title.trim());

  useEffect(() => {
    heading.current.focus();
    heading.current.scrollIntoView({ block: 'nearest' });
  }, []);

  useEffect(() => {
    if (!code) return;
    const request = new AbortController();
    apiRequest(`${endpoint}/${code}`, { signal: request.signal }).then((test) => {
      if (request.signal.aborted) return;
      setSaved(test);
      setPreview(test);
      setForm({ track: test.track, difficulty: test.difficulty, title: test.title });
      setOperation('');
    }, (error) => {
      if (request.signal.aborted) return;
      setIssue(error);
      setOperation('');
    });
    return () => request.abort();
  }, [code, retry]);

  function changeField(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
    setIssue(null);
  }

  async function generate() {
    setOperation('generate');
    setIssue(null);
    try {
      const { track, difficulty, title } = form;
      const next = await apiRequest(`${endpoint}/preview`, {
        method: 'POST',
        body: JSON.stringify({ mode, track, difficulty, previousQuestionIds: preview?.track === track ? questionIds(preview) : [] }),
      });
      setPreview(next);
      if (!title.trim()) setForm((current) => ({
        ...current,
        title: `${QUESTION_TRACK_LABELS[track]} Full Mock · ${MOCK_DIFFICULTY_LABELS[difficulty]}`,
      }));
    } catch (error) {
      setIssue(error);
    } finally {
      setOperation('');
    }
  }

  async function save() {
    setOperation('save');
    setIssue(null);
    try {
      const test = await apiRequest(`${endpoint}/${saved?.blueprintCode ?? preview.blueprintCode}`, {
        method: 'PUT',
        body: JSON.stringify({ ...form, mode, revision: saved?.revision ?? 0, questionIds: questionIds(preview) }),
      });
      onSaved(test);
    } catch (error) {
      setIssue(error);
    } finally {
      setOperation('');
    }
  }

  return (
    <section aria-labelledby="mock-builder-heading" className={`${panel} space-y-4 p-4 sm:p-5`}>
      <header className="flex items-center justify-between gap-2">
        <h2 ref={heading} tabIndex={-1} id="mock-builder-heading" className="text-lg font-bold">{code ? 'Edit mock draft' : 'Build a full mock'}</h2>
        <button type="button" aria-label="Close mock builder" title="Close mock builder" disabled={saving} onClick={onClose} className={iconButton}>
          <X aria-hidden="true" className="size-4" />
        </button>
      </header>
      {operation === 'load' && <div role="status" aria-label="Loading mock draft" className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((item) => <Shimmer key={item} variant="block" className="h-11 rounded-xl" />)}
      </div>}
      {loadFailed && <button type="button" className={actionButton} onClick={() => {
        setIssue(null);
        setOperation('load');
        setRetry((value) => value + 1);
      }}>Retry loading draft</button>}
      {(!code || saved) && <>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
          <label className="min-w-0 space-y-1 text-xs font-semibold sm:col-span-2 lg:col-span-1">
            <span className="block">Mock test name</span>
            <input className={`${field} px-3`} placeholder="Enter a name" value={form.title} maxLength={180}
              disabled={Boolean(operation)} onChange={(event) => changeField('title', event.target.value)} />
          </label>
          <SelectFilter label="Exam track" options={{ core: QUESTION_TRACK_LABELS.core, academic: QUESTION_TRACK_LABELS.academic }}
            value={form.track} onChange={(value) => changeField('track', value)} disabled={Boolean(code || operation)} />
          <SelectFilter label="Overall difficulty" options={MOCK_DIFFICULTY_LABELS} value={form.difficulty}
            onChange={(value) => changeField('difficulty', value)} disabled={Boolean(operation)} />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <strong>{plan.questionCount} questions · {plan.durationMinutes} min</strong>
          <span className={subtle}>{plan.sections.map(({ label, questionCount }) => `${label} ${questionCount}`).join(' · ')}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={subtle}>Target mix</span>
          <QuestionMix counts={MOCK_DIFFICULTY_MIXES[form.difficulty]} percentages />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={Boolean(operation)} onClick={generate} className={matchingPreview ? actionButton : primaryButton}>
            <Shuffle aria-hidden="true" className="size-4" />
            {generating ? 'Selecting questions…' : matchingPreview ? 'Shuffle questions' : 'Generate preview'}
          </button>
          {preview && <button type="button" disabled={!saveEnabled || Boolean(operation)} onClick={() => setConfirmSave(true)} className={primaryButton}>
            <Save aria-hidden="true" className="size-4" /> Save draft
          </button>}
          <span role="status" className={subtle}>
            {generating && 'Checking the published question bank.'}
            {!generating && preview && !matchingPreview && 'Generate a preview for your current settings to save.'}
          </span>
        </div>
      </>}
      {issue && <div role="alert" className="space-y-1 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-800 dark:text-rose-300">
        <p>{issue.message}</p>
        {issue.details?.shortages && <ul className="list-disc space-y-0.5 pl-5">
          {issue.details.shortages.map(({ title, skill, required, available }) => (
            <li key={`${skill}/${title}`}>{title} ({skill}) · {available} available, {required} needed</li>
          ))}
        </ul>}
        {issue.details?.availableMix && <QuestionMix counts={issue.details.availableMix} />}
      </div>}
      {preview && <QuestionReview key={preview.blueprintCode} draft={preview} />}
      <ConfirmDeleteModal open={confirmSave} native primary confirmIcon={ClipboardList} title="Save mock draft?"
        message={saved ? 'Save this version of the full mock and its selected questions.' : 'Save this full mock and its selected questions to the ApexPanel catalog.'}
        itemLabel={form.title.trim()} confirmLabel="Save draft" busyLabel="Saving…" busy={saving}
        error={confirmSave ? issue?.message : undefined} onCancel={() => setConfirmSave(false)} onConfirm={save} />
    </section>
  );
}
