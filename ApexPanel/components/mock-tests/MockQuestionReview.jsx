import { Fragment } from 'react';
import { Eye, RefreshCw, Trash2 } from 'lucide-react';
import { MOCK_DIFFICULTY_LABELS, MOCK_SKILLS } from '../../../backend/shared/mockTestPlans.js';
import { findPracticeTaskMeta } from '../../../backend/shared/practiceTasksMeta.js';
import { fullMockPart } from '../../../backend/shared/mockTestTiming.js';
import { getQuestionReference } from '../../../backend/shared/questionReference.js';
import { MockOrderControls, useMockReorder } from './MockOrderControls';
import { iconButton } from './mockTestControls';

const tones = {
  easy: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
  medium: 'bg-amber-500/10 text-amber-900 dark:text-amber-300',
  hard: 'bg-rose-500/10 text-rose-800 dark:text-rose-300',
};

export function QuestionMix({ counts, percentages = false }) {
  return <dl className="flex flex-wrap gap-2 text-xs font-semibold tabular-nums">
    {Object.entries(MOCK_DIFFICULTY_LABELS).map(([level, label]) => <div key={level} className={`flex gap-1.5 rounded-full px-2.5 py-1 ${tones[level]}`}>
      <dt>{label}</dt><dd>{counts[level]}{percentages && '%'}</dd>
    </div>)}
    {counts.unrated > 0 && <div className="flex gap-1 rounded-full bg-slate-500/10 px-2.5 py-1"><dt>Unrated</dt><dd>{counts.unrated}</dd></div>}
  </dl>;
}

export default function MockQuestionReview({ mode, track, questions, onChange, onReplace, onPreview, canEdit, canOpenQuestionBank, disabled }) {
  const reorder = useMockReorder(questions, onChange);
  const counts = { easy: 0, medium: 0, hard: 0, unrated: 0 };
  const groups = [];
  for (const [index, question] of questions.entries()) {
    counts[question.difficulty ?? 'unrated'] += 1;
    const { skill, taskSlug } = question;
    const task = findPracticeTaskMeta(skill, taskSlug).title;
    const section = mode === 'timed_sectional' ? task : mode === 'full' && fullMockPart(skill) === 'speakingWriting'
      ? 'Speaking & Writing' : (MOCK_SKILLS[skill] ?? 'Questions');
    let group = groups.at(-1);
    if (group?.section !== section) {
      group = { section, start: index, rows: [] };
      groups.push(group);
    }
    group.rows.push({ question, index, task });
  }

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-bold">{questions.length} questions</h3><QuestionMix counts={counts} /></div>
    <ol aria-label="Question order" className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-zinc-800 dark:border-zinc-700">
      {groups.map(({ section, start, rows }) => <Fragment key={`${section}/${start}`}>
        <li className="bg-slate-50 px-3 py-2.5 text-xs dark:bg-zinc-800" role="presentation">
          <h4 className="flex items-center justify-between gap-2 font-bold">{section}<span className="font-medium tabular-nums">{rows.length} questions</span></h4>
        </li>
        {rows.map(({ question, index, task }) => {
          const { id, title, difficulty, skill, taskSlug, questionCode } = question;
          const reference = getQuestionReference(question);
          const url = new URLSearchParams({ view: 'questions', track, skill, task: taskSlug, questionCode });
          return <li key={id} {...(canEdit && !disabled ? reorder.itemProps(index) : {})} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="min-w-8 text-center text-xs font-bold tabular-nums text-slate-500 dark:text-zinc-400">{index + 1}</span>
              <div className="min-w-0">
                {canOpenQuestionBank ? <a href={`/apexpanel?${url}`} target="_blank" rel="noopener"
                  className="wrap-anywhere text-sm font-semibold text-cyan-800 hover:underline dark:text-cyan-300">{title}</a>
                  : <p className="wrap-anywhere text-sm font-semibold">{title}</p>}
                <p className="text-xs text-slate-600 dark:text-zinc-400">{reference} · {task} · {MOCK_DIFFICULTY_LABELS[difficulty] ?? 'Unrated'}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <button type="button" disabled={disabled} className={iconButton} aria-label={`Preview ${reference}`} title="Preview question"
                onClick={() => onPreview(question)}><Eye aria-hidden="true" className="size-4" /></button>
              {canEdit && <>
                <MockOrderControls index={index} length={questions.length} reorder={reorder} label={reference} disabled={disabled} />
                <button type="button" disabled={disabled} className={iconButton} data-replace-question={id} aria-label={`Replace ${reference}`} title="Replace question"
                  onClick={() => onReplace(index)}><RefreshCw aria-hidden="true" className="size-4" /></button>
                <button type="button" disabled={disabled} className={iconButton} aria-label={`Remove ${reference}`} title="Remove question"
                  onClick={() => onChange(questions.filter((item) => item.id !== id))}><Trash2 aria-hidden="true" className="size-4" /></button>
              </>}
            </div>
          </li>;
        })}
      </Fragment>)}
    </ol>
  </div>;
}
