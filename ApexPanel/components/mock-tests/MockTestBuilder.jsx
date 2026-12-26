import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ClipboardList, Plus, RefreshCw, Save, Shuffle, Trash2 } from 'lucide-react';
import { findPracticeTaskMeta, QUESTION_TRACK_LABELS } from '../../../backend/shared/practiceTasksMeta.js';
import { MOCK_CATALOG_KINDS } from '../../../backend/shared/mockCatalogKinds.js';
import { getMockPlanTiming, resizeMockTestPlan } from '../../../backend/shared/mockPresetPlans.js';
import { FULL_MOCK_QUESTION_RANGE, getMockTiming, isFullMockQuestionCount, orderFullMockQuestions } from '../../../backend/shared/mockTestTiming.js';
import {
  getMockTestPlan, MOCK_DIFFICULTY_LABELS, MOCK_DIFFICULTY_MIXES, MOCK_MODE_LABELS, MOCK_SKILLS,
} from '../../../backend/shared/mockTestPlans.js';
import { getQuestionReference } from '../../../backend/shared/questionReference.js';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { apiRequest } from '../../services/adminApiRequest';
import MockDialog from './MockDialog';
import { MockOrderControls, useMockReorder } from './MockOrderControls';
import MockQuestionPicker from './MockQuestionPicker';
import { actionButton, field, iconButton, primaryButton, SelectFilter } from './mockTestControls';

const endpoint = '/api/mock-tests/drafts';
const subtle = 'text-xs text-slate-600 dark:text-zinc-400';
const tones = {
  easy: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
  medium: 'bg-amber-500/10 text-amber-900 dark:text-amber-300',
  hard: 'bg-rose-500/10 text-rose-800 dark:text-rose-300',
};
const ids = (questions) => questions.map(({ id }) => id);

function QuestionMix({ counts, percentages = false }) {
  return <dl className="flex flex-wrap gap-2 text-xs font-semibold tabular-nums">
    {Object.entries(MOCK_DIFFICULTY_LABELS).map(([level, label]) => (
      <div key={level} className={`flex gap-1.5 rounded-full px-2.5 py-1 ${tones[level]}`}>
        <dt>{label}</dt><dd>{counts[level]}{percentages && '%'}</dd>
      </div>
    ))}
    {counts.unrated > 0 && <div className="flex gap-1 rounded-full bg-slate-500/10 px-2.5 py-1"><dt>Unrated</dt><dd>{counts.unrated}</dd></div>}
  </dl>;
}

function QuestionReview({ track, questions, onChange, onReplace, disabled }) {
  const reorder = useMockReorder(questions, onChange);
  const counts = { easy: 0, medium: 0, hard: 0, unrated: 0 };
  for (const { difficulty } of questions) counts[difficulty ?? 'unrated'] += 1;
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-bold">{questions.length} selected</h3><QuestionMix counts={counts} /></div>
    <ol aria-label="Question order" className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-zinc-800 dark:border-zinc-700">
      {questions.map((question, index) => {
        const { id, title, difficulty, skill, taskSlug, questionCode } = question;
        const reference = getQuestionReference(question);
        const url = new URLSearchParams({ view: 'questions', track, skill, task: taskSlug, questionCode });
        return <li key={id} {...reorder.itemProps(index)} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="min-w-8 text-center text-xs font-bold tabular-nums text-slate-500 dark:text-zinc-400">{index + 1}</span>
            <div className="min-w-0">
              <a href={`/apexpanel?${url}`} target="_blank" rel="noopener" className="text-sm font-semibold wrap-anywhere text-cyan-800 hover:underline dark:text-cyan-300">{title}</a>
              <div className={subtle}>{reference} · {findPracticeTaskMeta(skill, taskSlug).title} · {MOCK_DIFFICULTY_LABELS[difficulty] ?? 'Unrated'}</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <MockOrderControls index={index} length={questions.length} reorder={reorder} label={reference} disabled={disabled} />
            <button type="button" disabled={disabled} className={iconButton} data-replace-question={id} aria-label={`Replace ${reference}`} title="Replace question"
              onClick={() => onReplace(index)}><RefreshCw aria-hidden="true" className="size-4" /></button>
            <button type="button" disabled={disabled} className={iconButton} aria-label={`Remove ${reference}`} title="Remove question"
              onClick={() => onChange(questions.filter((item) => item.id !== id))}><Trash2 aria-hidden="true" className="size-4" /></button>
          </div>
        </li>;
      })}
    </ol>
  </div>;
}

export default function MockTestBuilder({ mode, code, initialScope, template, onClose, onSaved }) {
  const initialTrack = initialScope?.track ?? 'core';
  const initialSkill = mode === 'full' ? 'all' : initialScope?.skillSection ?? 'reading';
  const builderBody = useRef(null);
  const replacementFocus = useRef(null);
  const [form, setForm] = useState(() => ({
    track: initialTrack, skillSection: initialSkill, difficulty: template?.difficulty ?? 'medium', title: template?.title ?? '',
    catalogKind: template?.catalogKind ?? 'preset', questionCount: template?.questionCount,
  }));
  const [questions, setQuestions] = useState([]);
  const [saved, setSaved] = useState(null);
  const [draftCode, setDraftCode] = useState(code);
  const [operation, setOperation] = useState(code ? 'load' : '');
  const [retry, setRetry] = useState(0);
  const [issue, setIssue] = useState(null);
  const [confirm, setConfirm] = useState('');
  const [picker, setPicker] = useState(null);
  const isFull = mode === 'full';
  const questionLimit = isFull ? FULL_MOCK_QUESTION_RANGE.max : 120;
  const rangeLabel = `${FULL_MOCK_QUESTION_RANGE.min}–${FULL_MOCK_QUESTION_RANGE.max}`;
  const basePlan = getMockTestPlan(form.track, mode, form.skillSection);
  const targetCount = form.questionCount ?? basePlan.questionCount;
  const canGenerate = !isFull || isFullMockQuestionCount(Number(targetCount));
  const plan = (canGenerate && resizeMockTestPlan(basePlan, Number(targetCount), form.track)) || basePlan;
  const plannedTiming = getMockPlanTiming(form.track, mode, plan);
  const timing = questions.length ? getMockTiming(form.track, mode, questions) : plannedTiming;
  const changed = !saved || saved.title !== form.title.trim() || saved.difficulty !== form.difficulty || (saved.catalogKind ?? 'preset') !== form.catalogKind ||
    saved.durationMinutes !== timing.durationMinutes || JSON.stringify(ids(saved.questions)) !== JSON.stringify(ids(questions));
  const needsPublish = saved && (!saved.isPublished || saved.publishedRevision !== saved.revision);
  const fullCountIncomplete = isFull && !isFullMockQuestionCount(questions.length);
  const lockedScope = Boolean(saved || code || operation);

  useLayoutEffect(() => {
    if (replacementFocus.current == null) return;
    const id = CSS.escape(String(replacementFocus.current));
    builderBody.current.querySelector(`[data-replace-question="${id}"]`)?.focus({ preventScroll: true });
    replacementFocus.current = null;
  }, [questions]);

  function loadDraft(test) {
    setSaved(test);
    setDraftCode(test.blueprintCode);
    setQuestions(test.mode === 'full' ? orderFullMockQuestions(test.questions) : test.questions);
    setForm({
      track: test.track, skillSection: test.skillSection, difficulty: test.difficulty,
      title: test.title, catalogKind: test.catalogKind ?? 'preset',
      questionCount: test.mode === 'full' && !isFullMockQuestionCount(test.questions.length) ? undefined : test.questions.length,
    });
  }

  useEffect(() => {
    if (!code) return;
    const request = new AbortController();
    apiRequest(`${endpoint}/${code}`, { signal: request.signal }).then((test) => {
      if (request.signal.aborted) return;
      loadDraft(test);
      setOperation('');
    }, (error) => {
      if (request.signal.aborted) return;
      setIssue(error);
      setOperation('');
    });
    return () => request.abort();
  }, [code, retry]);

  function changeField(name, value) {
    const next = { ...form, [name]: value };
    if (name === 'track' || name === 'skillSection') {
      next.questionCount = undefined;
      setQuestions([]);
    }
    setForm(next);
    setIssue(null);
  }

  async function generate() {
    setOperation('generate');
    setIssue(null);
    try {
      const next = await apiRequest(`${endpoint}/preview`, {
        method: 'POST', body: JSON.stringify({ ...form, mode, questionCount: plan.questionCount, previousQuestionIds: ids(questions) }),
      });
      setQuestions(next.questions);
      if (!draftCode) setDraftCode(next.blueprintCode);
      if (!form.title.trim()) setForm((current) => ({
        ...current,
        title: `${QUESTION_TRACK_LABELS[form.track]} ${MOCK_SKILLS[form.skillSection] ?? ''} ${MOCK_MODE_LABELS[mode]} · ${MOCK_DIFFICULTY_LABELS[form.difficulty]}`.replace(/\s+/g, ' '),
      }));
      setConfirm('');
    } catch (error) {
      setIssue(error);
    } finally {
      setOperation('');
    }
  }

  async function commit() {
    setOperation(confirm);
    setIssue(null);
    const target = draftCode ?? `apex-mock-${crypto.randomUUID()}`;
    setDraftCode(target);
    try {
      const save = confirm === 'save';
      const body = save
        ? { ...form, mode, questionIds: ids(questions), revision: saved?.revision ?? 0 }
        : { published: confirm === 'publish', revision: saved.revision };
      const test = await apiRequest(`${endpoint}/${target}${save ? '' : '/publication'}`, { method: 'PUT', body: JSON.stringify(body) });
      loadDraft(test);
      onSaved(test, confirm);
      setConfirm('');
    } catch (error) {
      setIssue(error);
    } finally {
      setOperation('');
    }
  }

  const actions = {
    save: { title: 'Save mock draft?', label: 'Save draft', pending: 'Saving…', detail: 'Save the selected questions in the order shown.' },
    publish: { title: 'Publish mock test?', label: 'Publish mock', pending: 'Publishing…', detail: 'Students will receive this fixed set of questions in the order shown. Ongoing attempts keep their original version.' },
    unpublish: { title: 'Unpublish mock test?', label: 'Unpublish mock', pending: 'Unpublishing…', detail: 'Remove this test from the student catalog. Ongoing attempts can still be completed.' },
    generate: { title: 'Replace the question list?', label: 'Generate new set', pending: 'Selecting questions…', detail: 'Replace the current selection with a new mixed set from the Question Bank.' },
  };
  const action = actions[confirm];
  const issueDetails = issue?.details;
  const selectionIssueDetails = issueDetails && <>
    {issueDetails.shortages && <ul className="list-disc ps-4">
      {issueDetails.shortages.map(({ title, skill, required, available }) => <li key={`${skill}/${title}`}>{title} ({skill}) · {available} available, {required} needed</li>)}
    </ul>}
    {issueDetails.availableMix && <QuestionMix counts={issueDetails.availableMix} />}
  </>;
  function chooseQuestion(question) {
    if (picker.index == null) {
      if (questions.length < questionLimit && !questions.some(({ id }) => id === question.id)) {
        const selected = [...questions, question];
        setQuestions(isFull ? orderFullMockQuestions(selected) : selected);
      }
      if (questions.length >= questionLimit - 1) setPicker(null);
    } else {
      replacementFocus.current = question.id;
      const selected = questions.map((item, index) => index === picker.index ? question : item);
      setQuestions(isFull ? orderFullMockQuestions(selected) : selected);
      setPicker(null);
    }
  }

  const title = saved?.title || (code ? 'Edit mock' : `New ${MOCK_MODE_LABELS[mode]}`);
  const status = saved && (saved.isPublished ? (needsPublish ? 'Published · Draft changes ready to publish' : 'Published') : 'Draft');
  const actionsBar = <div className="flex flex-wrap justify-end gap-2">
    <button type="button" className={primaryButton} disabled={Boolean(code && !saved) || !changed || !questions.length || questions.length > questionLimit || !form.title.trim() || Boolean(operation)}
      onClick={() => setConfirm('save')}><Save aria-hidden="true" className="size-4" />Save draft</button>
    {needsPublish && <button type="button" className={primaryButton} disabled={changed || fullCountIncomplete || Boolean(operation)} onClick={() => setConfirm('publish')}>{saved.isPublished ? 'Publish changes' : 'Publish'}</button>}
    {saved?.isPublished && <button type="button" className={actionButton} disabled={Boolean(operation)} onClick={() => setConfirm('unpublish')}>Unpublish</button>}
  </div>;

  return <MockDialog title={title} description={status} closeLabel="Close mock builder"
    onClose={onClose} busy={Boolean(picker || action || (operation && operation !== 'load'))} footer={actionsBar}>
    <div ref={builderBody} className="apex-mock-dialog-scroll space-y-4 px-4 py-4 sm:px-5">
      {operation === 'load' && <div role="status" aria-label="Loading mock draft" className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((item) => <Shimmer key={item} variant="block" className="h-11 rounded-xl" />)}
      </div>}
      {code && !saved && operation !== 'load' && <button type="button" className={actionButton} onClick={() => {
        setIssue(null); setOperation('load'); setRetry((value) => value + 1);
      }}>Retry loading draft</button>}
      {(!code || saved) && <>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="min-w-0 space-y-1 text-xs font-semibold sm:col-span-2"><span className="block">Mock test name</span>
            <input className={`${field} px-3`} value={form.title} maxLength={180} disabled={Boolean(operation)}
              onChange={(event) => changeField('title', event.target.value)} /></label>
          <SelectFilter label="Exam track" options={{ core: QUESTION_TRACK_LABELS.core, academic: QUESTION_TRACK_LABELS.academic }}
            value={form.track} onChange={(value) => changeField('track', value)} disabled={lockedScope} />
          {mode !== 'full' && <SelectFilter label={mode === 'sectional' ? 'Scored skill' : 'Timed module'} options={MOCK_SKILLS} value={form.skillSection}
            onChange={(value) => changeField('skillSection', value)} disabled={lockedScope} />}
          <SelectFilter label="Overall difficulty" options={MOCK_DIFFICULTY_LABELS} value={form.difficulty}
            onChange={(value) => changeField('difficulty', value)} disabled={Boolean(operation)} />
          <SelectFilter label="Mock category" options={MOCK_CATALOG_KINDS} value={form.catalogKind}
            onChange={(value) => changeField('catalogKind', value)} disabled={Boolean(operation)} />
          {isFull && <label className="min-w-0 space-y-1 text-xs font-semibold">
            <span className="block">Questions to generate ({rangeLabel})</span>
            <input type="number" min={FULL_MOCK_QUESTION_RANGE.min} max={questionLimit} className={`${field} px-3`}
              value={targetCount} disabled={Boolean(operation)} aria-invalid={!canGenerate}
              onChange={(event) => changeField('questionCount', event.target.value)} />
          </label>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <strong>{plan.questionCount} suggested questions</strong>
          {isFull && canGenerate && questions.length > 0 && questions.length !== plan.questionCount && <span className={subtle}>{plannedTiming.durationMinutes} min if generated</span>}
          <span className={subtle}>{plan.sections.map(({ label, questionCount }) => `${label} ${questionCount}`).join(' · ')}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" aria-live="polite">
          <strong>{timing.durationMinutes} min {mode === 'sectional' ? 'estimated' : 'allowed'}{questions.length > 0 ? ' for selected questions' : ''}</strong>
          {isFull && timing.parts.map(({ label, minutes }) => <span key={label} className={subtle}>{label} {minutes} min</span>)}
        </div>
        {isFull && <p className={subtle}>
          {fullCountIncomplete ? `Select ${rangeLabel} questions to publish. ` : ''}Questions are grouped by exam part and can be moved within that part.
        </p>}
        <div className="flex flex-wrap items-center gap-2"><span className={subtle}>Automatic mix</span><QuestionMix counts={MOCK_DIFFICULTY_MIXES[form.difficulty]} percentages /></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={actionButton} disabled={Boolean(operation) || !canGenerate} onClick={() => questions.length ? setConfirm('generate') : generate()}>
            <Shuffle aria-hidden="true" className="size-4" />{operation === 'generate' ? 'Selecting questions…' : 'Generate question set'}
          </button>
          <button type="button" className={actionButton} disabled={Boolean(operation) || questions.length >= questionLimit} onClick={() => setPicker({ index: null })}>
            <Plus aria-hidden="true" className="size-4" /> Add questions
          </button>
        </div>
      </>}
      {issue && !confirm && <div role="alert" className="space-y-1 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-800 dark:text-rose-300">
        <p>{issue.message}</p>
        {selectionIssueDetails}
      </div>}
      {questions.length > 0 && <QuestionReview track={form.track} questions={questions} onChange={(next) => setQuestions(isFull ? orderFullMockQuestions(next) : next)} disabled={Boolean(operation)}
        onReplace={(index) => setPicker({ index })} />}
    </div>
    {picker && <MockQuestionPicker form={form} mode={mode} plan={plan} selected={new Set(ids(questions))}
      replacing={questions[picker.index]} onPick={chooseQuestion} onClose={() => setPicker(null)} />}
    <ConfirmDeleteModal open={Boolean(action)} native primary={confirm !== 'unpublish'} confirmIcon={ClipboardList}
      title={action?.title} message={action?.detail} confirmLabel={action?.label} itemLabel={form.title.trim()}
      busy={Boolean(operation) && confirm === operation} busyLabel={action?.pending} error={confirm ? issue?.message : undefined}
      onCancel={() => { setIssue(null); setConfirm(''); }}
      onConfirm={confirm === 'generate' ? generate : commit}>
      {confirm === 'generate' && selectionIssueDetails && <div className="text-xs">{selectionIssueDetails}</div>}
    </ConfirmDeleteModal>
  </MockDialog>;
}
