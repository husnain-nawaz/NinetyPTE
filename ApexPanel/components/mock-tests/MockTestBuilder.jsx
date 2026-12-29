import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ClipboardList, Plus, Save, Shuffle } from 'lucide-react';
import { QUESTION_TRACK_LABELS } from '../../../backend/shared/practiceTasksMeta.js';
import { MOCK_CATALOG_KINDS } from '../../../backend/shared/mockCatalogKinds.js';
import { getMockPlanTiming, resizeMockTestPlan } from '../../../backend/shared/mockPresetPlans.js';
import { FULL_MOCK_QUESTION_RANGE, getMockTiming, isFullMockQuestionCount, orderFullMockQuestions } from '../../../backend/shared/mockTestTiming.js';
import {
  getMockTestPlan, isMockDifficultyTarget, MAX_AUTOMATIC_HARD_PERCENT, MOCK_DIFFICULTY_LABELS, MOCK_DIFFICULTY_PERCENT_STEP,
  MOCK_GENERATION_PRESETS, MOCK_MODE_LABELS, MOCK_SKILLS,
} from '../../../backend/shared/mockTestPlans.js';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { apiRequest } from '../../services/adminApiRequest';
import DifficultyBadge, { DifficultySelect } from '../DifficultyBadge';
import MockDialog from './MockDialog';
import { MockPreviewSkeleton } from './MockPreviewSkeleton';
import MockQuestionPicker from './MockQuestionPicker';
import MockQuestionPreview, { mockBankPreviewUrl } from './MockQuestionPreview';
import MockQuestionReview, { QuestionMix } from './MockQuestionReview';
import { actionButton, field, primaryButton, SelectFilter } from './mockTestControls';

const endpoint = '/api/mock-tests/drafts';
const subtle = 'text-xs text-slate-600 dark:text-zinc-400';
const ids = (questions) => questions.map(({ id }) => id);
const difficultyLevels = Object.entries(MOCK_DIFFICULTY_LABELS);

function generationSettings(mock) {
  const { difficulty = 'medium', generationPreset = difficulty, difficultyMix } = mock ?? {};
  const preset = Object.hasOwn(MOCK_GENERATION_PRESETS, generationPreset) ? generationPreset : 'medium';
  return {
    generationPreset: preset,
    difficultyMix: isMockDifficultyTarget(difficultyMix) ? difficultyMix : MOCK_GENERATION_PRESETS[preset].mix,
  };
}

function DifficultyMixFields({ preset, mix, valid, disabled, onPreset, onMix }) {
  const help = useId();
  const total = Object.values(mix).reduce((sum, value) => sum + value, 0);
  const customized = difficultyLevels.some(([level]) => mix[level] !== MOCK_GENERATION_PRESETS[preset].mix[level]);

  return <fieldset aria-describedby={help} className="space-y-2">
    <legend className="sr-only">Automatic difficulty mix</legend>
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
      <label className="col-span-3 min-w-0 space-y-1 text-xs font-semibold sm:col-span-1">
        <span className="block">Generation preset</span>
        <select className={`${field} px-2 sm:px-3`} value={preset} disabled={disabled} onChange={(event) => onPreset(event.target.value)}>
          {Object.entries(MOCK_GENERATION_PRESETS).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {difficultyLevels.map(([level, label]) => {
        const maximum = level === 'hard' ? MAX_AUTOMATIC_HARD_PERCENT : 100;
        const values = Array.from({ length: maximum / MOCK_DIFFICULTY_PERCENT_STEP + 1 }, (_, index) => index * MOCK_DIFFICULTY_PERCENT_STEP);
        return <label key={level} className="min-w-0 space-y-1 text-xs font-semibold">
          <span className="block">{label} %</span>
          <select className={`${field} px-2 sm:px-3`} data-apex-difficulty={level} value={mix[level]} disabled={disabled}
            aria-invalid={!valid} onChange={(event) => onMix(level, Number(event.target.value))}>
            {values.map((value) => <option key={value} value={value}>{value}%</option>)}
          </select>
        </label>;
      })}
    </div>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p id={help} aria-live="polite" className={valid ? subtle : 'text-xs text-rose-700 dark:text-rose-300'}>
        <strong>Total {total}%.</strong> {!valid && 'Set the total to 100%. '}Difficult has a {MAX_AUTOMATIC_HARD_PERCENT}% limit for automatic sets.
      </p>
      {customized && <button type="button" className="min-h-11 text-xs font-semibold underline" disabled={disabled}
        onClick={() => onPreset(preset)}>Reset mix to preset</button>}
    </div>
  </fieldset>;
}

export default function MockTestBuilder({ mode, code, initialScope, template, summary, preview = false, canPublish = true, canOpenQuestionBank, onClose, onSaved }) {
  const initialTrack = initialScope?.track ?? 'core';
  const initialSkill = mode === 'full' ? 'all' : initialScope?.skillSection ?? 'reading';
  const builderBody = useRef(null);
  const replacementFocus = useRef(null);
  const mounted = useRef(false);
  const [form, setForm] = useState(() => ({
    track: initialTrack, skillSection: initialSkill, difficulty: template?.difficulty ?? 'medium', title: template?.title ?? '',
    catalogKind: template?.catalogKind ?? 'preset', questionCount: template?.questionCount,
    ...generationSettings(template),
  }));
  const [questions, setQuestions] = useState([]);
  const [generated, setGenerated] = useState(null);
  const [saved, setSaved] = useState(null);
  const [draftCode, setDraftCode] = useState(code);
  const [operation, setOperation] = useState(code ? 'load' : '');
  const [retry, setRetry] = useState(0);
  const [issue, setIssue] = useState(null);
  const [confirm, setConfirm] = useState('');
  const [picker, setPicker] = useState(null);
  const [questionPreview, setQuestionPreview] = useState(null);
  const isFull = mode === 'full';
  const questionLimit = isFull ? FULL_MOCK_QUESTION_RANGE.max : 120;
  const rangeLabel = `${FULL_MOCK_QUESTION_RANGE.min}–${FULL_MOCK_QUESTION_RANGE.max}`;
  const basePlan = getMockTestPlan(form.track, mode, form.skillSection);
  const targetCount = form.questionCount ?? basePlan.questionCount;
  const canGenerate = !isFull || isFullMockQuestionCount(Number(targetCount));
  const validMix = isMockDifficultyTarget(form.difficultyMix);
  const plan = (canGenerate && resizeMockTestPlan(basePlan, Number(targetCount), form.track)) || basePlan;
  const plannedTiming = getMockPlanTiming(form.track, mode, plan);
  const timing = questions.length ? getMockTiming(form.track, mode, questions) : plannedTiming;
  const savedGeneration = generationSettings(saved);
  const changed = !saved || saved.title !== form.title.trim() || saved.difficulty !== form.difficulty || (saved.catalogKind ?? 'preset') !== form.catalogKind ||
    savedGeneration.generationPreset !== form.generationPreset ||
    difficultyLevels.some(([level]) => savedGeneration.difficultyMix[level] !== form.difficultyMix[level]) ||
    saved.durationMinutes !== timing.durationMinutes || JSON.stringify(ids(saved.questions)) !== JSON.stringify(ids(questions));
  const needsPublish = saved && (!saved.isPublished || saved.publishedRevision !== saved.revision);
  const fullCountIncomplete = isFull && !isFullMockQuestionCount(questions.length);
  const lockedScope = Boolean(saved || code || operation);
  const selectedGeneration = generated?.ids === JSON.stringify(ids(questions)) ? generated : null;
  const coverage = form.catalogKind === 'prediction' ? selectedGeneration?.predictionCoverage : null;

  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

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
      ...generationSettings(test),
    });
  }

  useEffect(() => {
    if (!code) return;
    const request = new AbortController();
    apiRequest(`${endpoint}/${code}`, { signal: request.signal }).then((test) => {
      if (request.signal.aborted) return;
      if (test.track === initialTrack && test.mode === mode) loadDraft(test);
      else setIssue(new Error('This mock is unavailable in the selected exam track and test type.'));
      setOperation('');
    }, (error) => {
      if (request.signal.aborted) return;
      setIssue(error);
      setOperation('');
    });
    return () => request.abort();
  }, [code, initialTrack, mode, retry]);

  function changeField(name, value) {
    const next = { ...form, [name]: value };
    if (name === 'skillSection') {
      next.questionCount = undefined;
      setQuestions([]);
    }
    setForm(next);
    setIssue(null);
  }

  function selectPreset(generationPreset) {
    const { difficulty, mix } = MOCK_GENERATION_PRESETS[generationPreset];
    setForm((current) => ({ ...current, difficulty, generationPreset, difficultyMix: mix }));
    setIssue(null);
  }

  async function generate() {
    if (!canGenerate || !validMix || operation) return;
    setOperation('generate');
    setIssue(null);
    try {
      const next = await apiRequest(`${endpoint}/preview`, {
        method: 'POST', body: JSON.stringify({ ...form, mode, questionCount: plan.questionCount, previousQuestionIds: ids(questions) }),
      });
      setQuestions(next.questions);
      setGenerated({ ids: JSON.stringify(ids(next.questions)), predictionCoverage: next.predictionCoverage, targetAdjusted: next.targetAdjusted });
      if (!draftCode) setDraftCode(next.blueprintCode);
      if (!form.title.trim()) setForm((current) => ({
        ...current,
        title: `${QUESTION_TRACK_LABELS[form.track]} ${MOCK_SKILLS[form.skillSection] ?? ''} ${MOCK_MODE_LABELS[mode]}${form.catalogKind === 'prediction' ? ' Prediction' : ''} · ${MOCK_DIFFICULTY_LABELS[form.difficulty]}`.replace(/\s+/g, ' '),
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
      if (!mounted.current) return;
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

  const mock = saved ?? summary;
  const title = preview ? (mock ? `Preview ${mock.title}` : 'Mock preview') : mock?.title || (code ? 'Edit mock' : `New ${MOCK_MODE_LABELS[mode]}`);
  const status = mock && (mock.isPublished ? (mock.publishedRevision !== mock.revision ? 'Published · Draft changes ready to publish' : 'Published') : 'Draft');
  const description = [QUESTION_TRACK_LABELS[initialTrack], status].filter(Boolean).join(' · ');
  const showPendingAction = preview && canPublish && operation === 'load';
  const actionsBar = (!preview || (canPublish && (saved || showPendingAction))) && <div className="flex flex-wrap justify-end gap-2">
    {showPendingAction && <Shimmer variant="block" className="h-11 w-24 rounded-xl" />}
    {!preview && <button type="button" className={primaryButton} disabled={Boolean(code && !saved) || !changed || !validMix || !questions.length || questions.length > questionLimit || !form.title.trim() || Boolean(operation)}
      onClick={() => setConfirm('save')}><Save aria-hidden="true" className="size-4" />Save draft</button>}
    {canPublish && needsPublish && <button type="button" className={primaryButton} disabled={(!preview && changed) || fullCountIncomplete || Boolean(operation)} onClick={() => setConfirm('publish')}>{saved.isPublished ? 'Publish changes' : 'Publish'}</button>}
    {canPublish && saved?.isPublished && <button type="button" className={actionButton} disabled={Boolean(operation)} onClick={() => setConfirm('unpublish')}>Unpublish</button>}
  </div>;

  return <MockDialog title={title} description={description} closeLabel={preview ? 'Close mock preview' : 'Close mock builder'}
    onClose={onClose} busy={Boolean(picker || questionPreview || action || (operation && operation !== 'load'))} footer={actionsBar}>
    <div ref={builderBody} aria-busy={operation === 'load'} className="apex-mock-dialog-scroll space-y-4 px-4 py-4 sm:px-5">
      {operation === 'load' && <MockPreviewSkeleton mode={mode} plan={basePlan} preview={preview} />}
      {code && !saved && operation !== 'load' && <button type="button" className={actionButton} onClick={() => {
        setIssue(null); setOperation('load'); setRetry((value) => value + 1);
      }}>Retry loading draft</button>}
      {(!code || saved) && !preview && <>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="min-w-0 space-y-1 text-xs font-semibold sm:col-span-2"><span className="block">Mock test name</span>
            <input className={`${field} px-3`} value={form.title} maxLength={180} disabled={Boolean(operation)}
              onChange={(event) => changeField('title', event.target.value)} /></label>
          {mode !== 'full' && <SelectFilter label={mode === 'sectional' ? 'Scored skill' : 'Timed module'} options={MOCK_SKILLS} value={form.skillSection}
            onChange={(value) => changeField('skillSection', value)} disabled={lockedScope} />}
          <label className="min-w-0 space-y-1 text-xs font-semibold">
            <span className="block">Overall difficulty</span>
            <DifficultySelect className={`${field} px-2 sm:px-3`} value={form.difficulty}
              onChange={(event) => selectPreset(event.target.value)} disabled={Boolean(operation)} />
          </label>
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
        <DifficultyMixFields preset={form.generationPreset} mix={form.difficultyMix} valid={validMix} disabled={Boolean(operation)}
          onPreset={selectPreset} onMix={(level, value) => changeField('difficultyMix', { ...form.difficultyMix, [level]: value })} />
        {selectedGeneration?.targetAdjusted && <p role="status" className="text-xs text-amber-800 dark:text-amber-300">
          Generated the closest available mix. Review the selected question counts below.
        </p>}
        {form.catalogKind === 'prediction' && <div className="space-y-1 text-sm" aria-live="polite">
          <p className={subtle}>Generation prioritizes this month’s manual predictions and questions reported by at least two students in the past 30 days.</p>
          {coverage && <p className={coverage.count * 2 < questions.length ? 'text-amber-800 dark:text-amber-300' : subtle}>
            <strong>{coverage.count} of {questions.length} questions have prediction signals</strong> · {coverage.manual} manual ({coverage.month}) · {coverage.recent} recently reported
            {coverage.count * 2 < questions.length && <span className="mt-1 block">Fewer than half matched. Review the question set before publishing as Prediction MT.</span>}
          </p>}
        </div>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={actionButton} disabled={Boolean(operation) || !canGenerate || !validMix} onClick={() => questions.length ? setConfirm('generate') : generate()}>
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
      {preview && saved && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span>{MOCK_MODE_LABELS[mode]}</span>
        <span>{MOCK_CATALOG_KINDS[form.catalogKind]}</span>
        <DifficultyBadge difficulty={form.difficulty} />
        <span>{timing.durationMinutes} min{mode === 'sectional' ? ' estimated' : ''}</span>
      </div>}
      {questions.length > 0 && <MockQuestionReview mode={mode} track={form.track} questions={questions}
        canEdit={!preview} canOpenQuestionBank={canOpenQuestionBank} onPreview={setQuestionPreview}
        onChange={(next) => setQuestions(isFull ? orderFullMockQuestions(next) : next)} disabled={Boolean(operation)}
        onReplace={(index) => setPicker({ index })} />}
      {preview && saved && questions.length === 0 && <p className={subtle}>No questions in this mock yet.</p>}
    </div>
    {picker && <MockQuestionPicker form={form} mode={mode} plan={plan} selected={new Set(ids(questions))}
      replacing={questions[picker.index]} onPick={chooseQuestion} onClose={() => setPicker(null)} />}
    {questionPreview && <MockQuestionPreview question={questionPreview} track={form.track}
      url={preview ? `${endpoint}/${code}/questions/${questionPreview.id}` : mockBankPreviewUrl(form, mode, questionPreview.id)}
      onClose={() => setQuestionPreview(null)} />}
    <ConfirmDeleteModal open={Boolean(action)} native primary={confirm !== 'unpublish'} confirmIcon={ClipboardList}
      title={action?.title} message={action?.detail} confirmLabel={action?.label} itemLabel={form.title.trim()}
      busy={Boolean(operation) && confirm === operation} busyLabel={action?.pending} error={confirm ? issue?.message : undefined}
      onCancel={() => { setIssue(null); setConfirm(''); }}
      onConfirm={confirm === 'generate' ? generate : commit}>
      {confirm === 'generate' && selectionIssueDetails && <div className="text-xs">{selectionIssueDetails}</div>}
    </ConfirmDeleteModal>
  </MockDialog>;
}
