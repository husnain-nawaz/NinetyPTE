import { useId, useRef } from 'react';
import { ArrowLeftRight, Eye, Trash2 } from 'lucide-react';
import { MOCK_DIFFICULTY_LABELS, MOCK_SKILLS } from '../../../backend/shared/mockTestPlans.js';
import { findPracticeTaskMeta } from '../../../backend/shared/practiceTasksMeta.js';
import { fullMockPart } from '../../../backend/shared/mockTestTiming.js';
import { getQuestionReference } from '../../../backend/shared/questionReference.js';
import DifficultyBadge from '../DifficultyBadge';
import PredictionBadge from '../PredictionBadge';
import MockPreviewSections from './MockPreviewSections';
import { iconButton } from './mockTestControls';
import { useMockReorder } from './useMockReorder';

export function QuestionMix({ counts, percentages = false }) {
  return <dl className="flex flex-wrap gap-2 text-xs font-semibold tabular-nums">
    {Object.entries(MOCK_DIFFICULTY_LABELS).map(([level, label]) => <div key={level} data-apex-difficulty={level}
      className="apex-difficulty-badge flex gap-1.5 rounded-full px-2.5 py-1">
      <dt>{label}</dt><dd>{counts[level]}{percentages && '%'}</dd>
    </div>)}
    {counts.unrated > 0 && <div className="flex gap-1 rounded-full bg-slate-500/10 px-2.5 py-1"><dt>Unrated</dt><dd>{counts.unrated}</dd></div>}
  </dl>;
}

export default function MockQuestionReview({ mode, track, questions, onChange, onReplace, onPreview, canEdit, canOpenQuestionBank, disabled }) {
  const listRef = useRef(null);
  const reorderHelp = useId();
  const canReorder = canEdit && !disabled && questions.length > 1;
  const reorderRow = useMockReorder(questions, onChange, {
    listRef, enabled: canReorder,
    canDrop: mode === 'full' ? (source, target) => fullMockPart(source.skill) === fullMockPart(target.skill) : undefined,
  });
  const counts = { easy: 0, medium: 0, hard: 0, unrated: 0 };
  const rows = questions.map((question, index) => {
    counts[Object.hasOwn(counts, question.difficulty) ? question.difficulty : 'unrated'] += 1;
    return { question, index, task: findPracticeTaskMeta(question.skill, question.taskSlug).title };
  });
  const summary = <div className="flex flex-wrap items-center gap-2">
    <h3 className="text-sm font-bold">{questions.length} questions</h3><QuestionMix counts={counts} />
  </div>;

  function renderQuestion({ question, index, task }) {
    const { id, title, difficulty, skill, taskSlug, questionCode } = question;
    const reference = getQuestionReference(question);
    const url = new URLSearchParams({ view: 'questions', track, skill, task: taskSlug, questionCode });
    return <li key={id} value={index + 1} {...reorderRow(index)} aria-describedby={canReorder ? reorderHelp : undefined}
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary data-[mock-draggable=true]:cursor-grab data-[mock-draggable=true]:select-none data-[mock-dragging=true]:cursor-grabbing data-[mock-dragging=true]:opacity-60 data-[drop-target=true]:bg-theme-primary/10 data-[drop-target=true]:ring-1 data-[drop-target=true]:ring-inset data-[drop-target=true]:ring-theme-primary">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="min-w-8 text-center text-xs font-bold tabular-nums text-slate-500 dark:text-zinc-400">{index + 1}</span>
        <div className="min-w-0">
          {canOpenQuestionBank ? <a href={`/apexpanel?${url}`} target="_blank" rel="noopener"
            draggable={canReorder ? false : undefined} data-mock-drag-origin={canReorder || undefined}
            className="wrap-anywhere text-sm font-semibold text-cyan-800 hover:underline data-[mock-drag-origin]:[-webkit-touch-callout:none] dark:text-cyan-300">{title}</a>
            : <p className="wrap-anywhere text-sm font-semibold">{title}</p>}
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-zinc-400">
            <span>{reference}{canEdit && ` · ${task}`}</span>
            <DifficultyBadge difficulty={difficulty} fallback="Unrated" />
            {question.isPrediction && <PredictionBadge />}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" disabled={disabled} className={iconButton} aria-label={`Preview ${reference}`} title="Preview question"
          onClick={() => onPreview(question)}><Eye aria-hidden="true" className="size-4" /></button>
        {canEdit && <>
          <button type="button" disabled={disabled} className={iconButton} data-replace-question={id} aria-label={`Replace ${reference}`} title="Replace question"
            onClick={() => onReplace(index)}><ArrowLeftRight aria-hidden="true" className="size-4" /></button>
          <button type="button" disabled={disabled} className={iconButton} aria-label={`Remove ${reference}`} title="Remove question"
            onClick={() => onChange(questions.filter((item) => item.id !== id))}><Trash2 aria-hidden="true" className="size-4" /></button>
        </>}
      </div>
    </li>;
  }

  if (!canEdit) return <div className="space-y-3">
    {summary}
    <MockPreviewSections mode={mode} rows={rows} renderQuestion={renderQuestion} />
  </div>;

  const groups = [];
  for (const row of rows) {
    const { index, task, question: { skill } } = row;
    const section = mode === 'timed_sectional' ? task : mode === 'full' && fullMockPart(skill) === 'speakingWriting'
      ? 'Speaking & Writing' : (MOCK_SKILLS[skill] ?? 'Questions');
    let group = groups.at(-1);
    if (group?.section !== section) {
      group = { section, start: index, rows: [] };
      groups.push(group);
    }
    group.rows.push(row);
  }

  return <div className="space-y-3">
    {summary}
    {canReorder && <p id={reorderHelp} className="text-xs text-slate-600 dark:text-zinc-400">
      <span className="hidden pointer-fine:inline">Drag a question row to reorder it.</span>
      <span className="pointer-fine:hidden">Press and hold a question row, then drag to reorder it.</span>
      <span className="sr-only"> With the keyboard, hold Alt and use the arrow keys on a question row.</span>
    </p>}
    <ol ref={listRef} aria-label="Question order" className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-zinc-800 dark:border-zinc-700">
      {groups.flatMap(({ section, start, rows }) => [
        <li key={`${section}/${start}`} className="bg-slate-50 px-3 py-2.5 text-xs dark:bg-zinc-800" role="presentation">
          <h4 className="flex items-center justify-between gap-2 font-bold">{section}<span className="font-medium tabular-nums">{rows.length} questions</span></h4>
        </li>,
        ...rows.map(renderQuestion),
      ])}
    </ol>
  </div>;
}
