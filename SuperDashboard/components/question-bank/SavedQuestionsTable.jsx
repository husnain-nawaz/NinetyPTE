import { Fragment, useState } from 'react';
import { ChevronDown, ChevronRight, Edit3, RefreshCw, Search, Trash2 } from 'lucide-react';
import AudioWaveformPlayer from '../../../PTEDashboard/shared/history/AudioWaveformPlayer';
import { LoadingNumber, TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { findPracticeTaskMeta, PRACTICE_SKILL_GROUPS, QUESTION_TRACK_LABELS } from '../../data/practiceTasksMeta';

const FILTERS = [
  { key: 'difficulty', label: 'Difficulty', options: [['', 'All difficulties'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Difficult']] },
  { key: 'status', label: 'Status', options: [['', 'All statuses'], ['active', 'Active'], ['inactive', 'Inactive']] },
  { key: 'prediction', label: 'Prediction', options: [['', 'All questions'], ['prediction', 'Predictions'], ['standard', 'Non-predictions']] },
];
const cardClass = 'overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#14171c]';
const controlClass = 'block w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-cyan-500 dark:border-zinc-700 dark:bg-[#0d0f12]';
const actionClass = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:border-cyan-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700';
const columnClass = 'px-3 py-3 align-top sm:px-4';
const loadingCellClass = 'h-14 px-3 sm:px-4';
const badgeClass = 'inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold';
const QUESTION_ROW_PLACEHOLDERS = ['h-5 w-4/5', 'h-4 w-4/5', 'h-5 w-3/4 rounded-md', 'h-4 w-2/3', 'h-5 w-3/4 rounded-md', 'h-4 w-2/3', 'h-6 w-4/5'];

function QuestionDetails({ item, editorMode, colSpan, agentLabel }) {
  const prompt = ['blanks-dropdown', 'blanks-dragdrop'].includes(editorMode)
    ? item.promptText?.replace(/\[\[([1-9]\d*)\]\]/g, '(Blank $1)')
    : item.promptText;
  const answers = Array.isArray(item.modelAnswer?.acceptedAnswers) ? item.modelAnswer.acceptedAnswers : [];

  return (
    <tr>
      <td colSpan={colSpan} className="space-y-2 bg-slate-50 px-4 py-4 dark:bg-[#0d0f12]">
        <div className="max-w-xl space-y-2">
          {(prompt || item.transcriptText) && <p className="whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-zinc-200">{prompt || item.transcriptText}</p>}
          {answers.length > 0 && <p><span className="font-bold">Answers</span> {answers.join(' / ')}</p>}
          {item.imageType && <p><span className="font-bold">Image category</span> {item.imageType}</p>}
          {agentLabel && <p><span className="font-bold">Voice agent</span> {agentLabel}</p>}
          {item.imageUrl && <img src={item.imageUrl} alt={item.title} className="max-h-48 max-w-full rounded-lg border border-slate-200 bg-white object-contain dark:border-zinc-700" />}
          {item.audioUrl && <AudioWaveformPlayer audioUrl={item.audioUrl} audioLabel="question audio" />}
          {item.videoUrl && <video src={item.videoUrl} aria-label={`${item.title} video`} controls playsInline preload="none" className="max-h-48 max-w-full rounded-lg bg-black" />}
          {!prompt && !item.transcriptText && !answers.length && !item.audioUrl && !item.imageUrl && !item.videoUrl && !item.imageType && !agentLabel && (
            <p className="text-slate-500 dark:text-zinc-400">No additional details for this question.</p>
          )}
        </div>
      </td>
    </tr>
  );
}

export default function SavedQuestionsTable({
  tableRef, track, taskScope, onTaskChange, filters, onFilterChange, onClearFilters,
  questionCode, onClearQuestionCode, page, busy, onEdit, onDelete, voiceAgents,
}) {
  const [expandedId, setExpandedId] = useState(null);
  const { items, loading, loadingMore, error, hasMore, loadMore, refresh } = page;
  const hasFilters = Object.values(filters).some(Boolean);
  const colSpan = 7;

  return (
    <section ref={tableRef} aria-labelledby="saved-questions-heading" aria-busy={loading || loadingMore} className={cardClass}>
      <div className="space-y-3 border-b border-slate-200 p-4 dark:border-zinc-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="saved-questions-heading" className="text-sm font-extrabold">Saved {QUESTION_TRACK_LABELS[track]} Questions</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              <LoadingNumber loading={loading} value={items?.length} /> {items?.length === 1 ? 'question' : 'questions'} shown
            </p>
          </div>
          <button type="button" onClick={refresh} disabled={loading} className={actionClass}>
            <RefreshCw aria-hidden="true" className="size-3.5" /> Refresh
          </button>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1.4fr_1.2fr_1fr_1fr_1fr]">
          <label className="space-y-1">
            <span className="text-xs font-semibold">Search</span>
            <span className="relative block">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <input type="search" placeholder="Title, code, or passage" maxLength={150} value={filters.search} onChange={(event) => onFilterChange('search', event.target.value)} className={`${controlClass} pl-7`} />
            </span>
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold">Task</span>
            <select value={taskScope} onChange={(event) => onTaskChange(event.target.value)} className={controlClass} disabled={busy}>
              <option value="all">All tasks</option>
              {PRACTICE_SKILL_GROUPS.map(({ skill, label, tasks }) => (
                <optgroup key={skill} label={label}>
                  {tasks.map(({ slug, title }) => <option key={slug} value={`${skill}/${slug}`}>{title}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          {FILTERS.map(({ key, label, options }) => (
            <label key={key} className="space-y-1">
              <span className="text-xs font-semibold">{label}</span>
              <select value={filters[key]} onChange={(event) => onFilterChange(key, event.target.value)} className={controlClass}>
                {options.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
              </select>
            </label>
          ))}
        </div>
        {(questionCode || hasFilters) && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {questionCode && (
              <span className="inline-flex flex-wrap items-center gap-2 rounded-lg bg-teal-50 px-2.5 py-1 text-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
                <span>Question <strong className="break-all">#{questionCode}</strong></span>
                <button type="button" onClick={onClearQuestionCode} className="cursor-pointer font-bold underline underline-offset-2">Show all questions</button>
              </span>
            )}
            {hasFilters && <button type="button" onClick={onClearFilters} className="cursor-pointer font-bold text-cyan-700 hover:underline dark:text-cyan-300">Clear filters</button>}
          </div>
        )}
        {error && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>}
      </div>
      {(loading || loadingMore) && (
        <p role="status" className="sr-only">{loadingMore ? 'Loading more questions' : 'Loading questions'}</p>
      )}
      <div className="overflow-x-auto" role="region" tabIndex={0} aria-label="Saved questions table">
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead className="bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-slate-600 dark:bg-[#0d0f12] dark:text-zinc-400">
            <tr>{['Question', 'Task', 'Tracks', 'Difficulty', 'Status', 'Prediction', 'Actions'].map((label) => <th key={label} scope="col" className={columnClass}>{label}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
            {loading ? (
              <TableRowsSkeleton cells={QUESTION_ROW_PLACEHOLDERS} cellClassName={loadingCellClass} />
            ) : !items?.length ? (
              <tr>
                <td colSpan={colSpan} className="px-4 py-10 text-center text-slate-500 dark:text-zinc-400">
                  {error ? 'Questions unavailable.' : 'No questions match this view.'}
                </td>
              </tr>
            ) : items.map((item) => {
              const task = findPracticeTaskMeta(item.skill, item.taskSlug);
              const expanded = expandedId === item.id;
              const tracks = item.tracks || [item.track || track];
              return (
                <Fragment key={item.id}>
                  <tr className="transition hover:bg-slate-50 dark:hover:bg-zinc-800/50">
                    <th scope="row" className={`${columnClass} max-w-64 font-normal`}>
                      <div className="font-bold [overflow-wrap:anywhere]">{item.title}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-cyan-700 dark:text-cyan-300">#{item.questionCode}</div>
                    </th>
                    <td className={columnClass}>
                      <span className="font-medium">{task.title}</span>
                      <span className="mt-0.5 block text-[10px] text-slate-500 dark:text-zinc-400">{task.skillLabel}</span>
                    </td>
                    <td className={columnClass}>
                      <div className="flex flex-wrap gap-1">
                        {tracks.map((id) => <span key={id} className={`${badgeClass} bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-200`}>{QUESTION_TRACK_LABELS[id]}</span>)}
                      </div>
                    </td>
                    <td className={`${columnClass} capitalize`}>{item.difficulty === 'hard' ? 'Difficult' : item.difficulty || '—'}</td>
                    <td className={columnClass}>
                      <span className={`${badgeClass} ${item.isActive
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                        : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300'}`}>
                        {item.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className={columnClass}>{item.isPrediction ? item.predictionMonth || 'Yes' : '—'}</td>
                    <td className={columnClass}>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" aria-expanded={expanded} onClick={() => setExpandedId(expanded ? null : item.id)} className={actionClass}>
                          {expanded ? <ChevronDown aria-hidden="true" className="size-3.5" /> : <ChevronRight aria-hidden="true" className="size-3.5" />}
                          Details
                        </button>
                        <button type="button" disabled={busy} onClick={() => onEdit(item)} className={actionClass}><Edit3 aria-hidden="true" className="size-3.5" /> Edit</button>
                        {onDelete && <button type="button" disabled={busy} onClick={() => onDelete(item)} className={`${actionClass} text-rose-700 hover:border-rose-500 dark:text-rose-300`}><Trash2 aria-hidden="true" className="size-3.5" /> Delete</button>}
                      </div>
                    </td>
                  </tr>
                  {expanded && (
                    <QuestionDetails
                      item={item}
                      colSpan={colSpan}
                      editorMode={task.editorMode}
                      agentLabel={voiceAgents.find(({ id }) => id === item.modelAnswer?.voiceAgent)?.label || item.modelAnswer?.voiceAgent}
                    />
                  )}
                </Fragment>
              );
            })}
            {loadingMore && <TableRowsSkeleton cells={QUESTION_ROW_PLACEHOLDERS} cellClassName={loadingCellClass} count={3} />}
          </tbody>
        </table>
      </div>
      {hasMore && (
        <div className="flex justify-center border-t border-slate-200 p-3 dark:border-zinc-800">
          <button type="button" onClick={loadMore} disabled={loadingMore} className={actionClass}>{loadingMore ? 'Loading more…' : 'Load more questions'}</button>
        </div>
      )}
    </section>
  );
}
