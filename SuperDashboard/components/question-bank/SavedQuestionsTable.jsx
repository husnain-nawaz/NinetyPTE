import { useEffect, useId, useRef, useState } from 'react';
import { Edit3, FileText, RefreshCw, Search, Trash2, X } from 'lucide-react';
import AudioWaveformPlayer from '../../../PTEDashboard/shared/history/AudioWaveformPlayer';
import { TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { findPracticeTaskMeta, PRACTICE_SKILL_GROUPS, QUESTION_TRACK_LABELS } from '../../../backend/shared/practiceTasksMeta.js';
import { formatQuestionReference } from '../../../backend/shared/questionReference.js';
import { supportsBothQuestionTracks } from '../../../backend/modules/question-bank/questionTracks.js';
import { TablePagination, TableViewport } from '../PaginatedTable';

const FILTERS = [
  { key: 'difficulty', label: 'Difficulty', options: [['', 'All difficulties'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Difficult']] },
  { key: 'status', label: 'Status', options: [['', 'All statuses'], ['draft', 'Draft'], ['active', 'Published']] },
  { key: 'prediction', label: 'Prediction', options: [['', 'All questions'], ['prediction', 'Predictions'], ['standard', 'Non-predictions']] },
];
const cardClass = 'overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#14171c]';
const controlClass = 'block w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-cyan-500 dark:border-zinc-700 dark:bg-[#0d0f12]';
const actionClass = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:border-cyan-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700';
const columnClass = 'px-3 py-3 align-top sm:px-4';
const loadingCellClass = 'h-16 px-3 sm:px-4';
const badgeClass = 'inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold';
const QUESTION_ROW_PLACEHOLDERS = ['h-5 w-4/5', 'h-4 w-4/5', 'h-5 w-3/4 rounded-md', 'h-4 w-2/3', 'h-5 w-3/4 rounded-md', 'h-4 w-2/3', 'h-6 w-4/5'];
const COLUMNS = [
  ['Question', ''], ['Task', 'w-[20%]'], ['Tracks', 'w-[12%]'], ['Difficulty', 'w-[9%]'],
  ['Status', 'w-[8%]'], ['Prediction', 'w-[10%]'], ['Actions', 'w-[17rem]'],
];

function QuestionDetailsDialog({ item, voiceAgents, onClose }) {
  const dialogRef = useRef(null);
  const headingId = useId();
  const task = findPracticeTaskMeta(item.skill, item.taskSlug);
  const prompt = ['blanks-dropdown', 'blanks-dragdrop'].includes(task.editorMode)
    ? item.promptText?.replace(/\[\[([1-9]\d*)\]\]/g, '(Blank $1)')
    : item.promptText;
  const answers = Array.isArray(item.modelAnswer?.acceptedAnswers) ? item.modelAnswer.acceptedAnswers : [];
  const voiceAgent = item.modelAnswer?.voiceAgent;
  const agentLabel = voiceAgents.find(({ id }) => id === voiceAgent)?.label || voiceAgent;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function closeDialog() {
    dialogRef.current.close();
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeDialog();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <div className="flex max-h-[calc(100dvh-2rem-2px)] flex-col">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 p-4 sm:px-6 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="min-w-0 space-y-1">
            <h2 id={headingId} className="text-lg leading-tight font-bold [overflow-wrap:anywhere]">{item.title || 'Untitled draft'}</h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-zinc-400">
              <span className="font-mono text-cyan-700 dark:text-cyan-300">{formatQuestionReference(item)}</span>
              <span>{task.title}</span>
            </div>
          </div>
          <button type="button" onClick={closeDialog} aria-label="Close question details" className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-zinc-400 dark:hover:bg-zinc-800">
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>
        <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-4 text-sm [overflow-wrap:anywhere] sm:p-6">
          {(prompt || item.transcriptText) && <p className="whitespace-pre-wrap text-slate-700 dark:text-zinc-200">{prompt || item.transcriptText}</p>}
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
      </div>
    </dialog>
  );
}

export default function SavedQuestionsTable({
  tableRef, track, taskScope, onTaskChange, filters, onFilterChange, onClearFilters,
  questionCode, onClearQuestionCode, page, busy, onEdit, onInherit, onDelete, onOpenRecycleBin, voiceAgents,
}) {
  const [selectedQuestion, setSelectedQuestion] = useState(null);
  const { items, data, loading, error, pageNumber, pageSize, changePage, changePageSize, refresh } = page;
  const focusedQuestion = items.find((item) => item.questionCode === questionCode);
  const hasFilters = Object.values(filters).some(Boolean);
  const colSpan = COLUMNS.length;

  return (
    <section ref={tableRef} aria-labelledby="saved-questions-heading" className={cardClass}>
      <div className="space-y-3 border-b border-slate-200 p-4 dark:border-zinc-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="saved-questions-heading" className="text-sm font-extrabold">Saved {QUESTION_TRACK_LABELS[track]} Questions</h2>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onOpenRecycleBin} className={actionClass}>
              <Trash2 aria-hidden="true" className="size-3.5" /> Recycle Bin
            </button>
            <button type="button" onClick={onClearFilters} disabled={!hasFilters} className={actionClass}>Clear filters</button>
            <button type="button" onClick={() => { if (!loading) refresh(); }} aria-disabled={loading} className={`${actionClass} aria-disabled:cursor-default aria-disabled:opacity-50`}>
              <RefreshCw aria-hidden="true" className="size-3.5" /> Refresh
            </button>
          </div>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1.4fr_1.2fr_1fr_1fr_1fr]">
          <label className="space-y-1">
            <span className="text-xs font-semibold">Search</span>
            <span className="relative block">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
              <input type="search" placeholder="Title, question number, or passage" maxLength={150} value={filters.search} onChange={(event) => onFilterChange('search', event.target.value)} className={`${controlClass} pl-7`} />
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
        {questionCode && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex flex-wrap items-center gap-2 rounded-lg bg-teal-50 px-2.5 py-1 text-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
              <span>{focusedQuestion ? `Question ${formatQuestionReference(focusedQuestion)}` : 'Selected question'}</span>
              <button type="button" onClick={onClearQuestionCode} className="cursor-pointer font-bold underline underline-offset-2">Show all questions</button>
            </span>
          </div>
        )}
      </div>
      {loading && <p role="status" className="sr-only">Loading questions</p>}
      <TableViewport label="Saved questions table" loading={loading}>
        <table className="w-full min-w-[56rem] table-fixed text-left text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-slate-600 dark:bg-[#0d0f12] dark:text-zinc-400">
            <tr>{COLUMNS.map(([label, width]) => <th key={label} scope="col" className={`${columnClass} ${width}`}>{label}</th>)}</tr>
          </thead>
          <tbody aria-busy={loading} className="divide-y divide-slate-200 dark:divide-zinc-800">
            {loading ? (
              <TableRowsSkeleton cells={QUESTION_ROW_PLACEHOLDERS} cellClassName={loadingCellClass} count={Math.min(pageSize, data?.items.length || 6)} />
            ) : !items.length ? (
              <tr>
                <td colSpan={colSpan} className="px-4 py-10 text-center text-slate-500 dark:text-zinc-400">
                  {error ? <span role="alert" className="font-semibold text-rose-700 dark:text-rose-300">{error}</span> : 'No questions match this view.'}
                </td>
              </tr>
            ) : items.map((item) => {
              const task = findPracticeTaskMeta(item.skill, item.taskSlug);
              const tracks = item.tracks || [item.track || track];
              const title = item.title || 'Untitled draft';
              const inherited = track === 'core' && item.inheritedByCore;
              const canInherit = track === 'academic' && item.isActive && !item.coreInRecycleBin && !tracks.includes('core')
                && supportsBothQuestionTracks(item.skill, item.taskSlug);
              return (
                <tr key={item.id} className="h-16 transition-colors hover:bg-slate-50 dark:hover:bg-zinc-800/50">
                  <th scope="row" className={`${columnClass} max-w-64 font-normal`}>
                    <div className="font-bold [overflow-wrap:anywhere]">{title}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-cyan-700 dark:text-cyan-300">{formatQuestionReference(item)}</div>
                  </th>
                  <td className={columnClass}>
                    <span className="font-medium">{task.title}</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500 dark:text-zinc-400">{task.skillLabel}</span>
                  </td>
                  <td className={columnClass}>
                    <div className="flex flex-wrap gap-1">
                      {tracks.map((id) => <span key={id} className={`${badgeClass} bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-200`}>{QUESTION_TRACK_LABELS[id]}</span>)}
                      {item.coreInRecycleBin && <span className={`${badgeClass} bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300`}>In Core Recycle Bin</span>}
                    </div>
                  </td>
                  <td className={`${columnClass} capitalize`}>{item.difficulty === 'hard' ? 'Difficult' : item.difficulty || '—'}</td>
                  <td className={columnClass}>
                    <span className={`${badgeClass} ${item.isActive
                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                      : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200'}`}>
                      {item.isActive ? 'Published' : 'Draft'}
                    </span>
                  </td>
                  <td className={columnClass}>{item.isPrediction ? item.predictionMonth || 'Yes' : '—'}</td>
                  <td className={columnClass}>
                    <div className="flex flex-wrap gap-1.5 whitespace-nowrap">
                      <button type="button" aria-haspopup="dialog" aria-label={`Details for ${title}`} onClick={() => setSelectedQuestion(item)} className={actionClass}>
                        <FileText aria-hidden="true" className="size-3.5" /> Details
                      </button>
                      <button type="button" disabled={busy} onClick={() => onEdit(item)} className={actionClass}>
                        <Edit3 aria-hidden="true" className="size-3.5" /> {inherited ? 'Edit source' : 'Edit'}
                      </button>
                      {canInherit && <button type="button" disabled={busy} onClick={() => onInherit(item)} className={actionClass}>Link to PTE Core</button>}
                      {onDelete && (!item.inheritedByCore || inherited) && (
                        <button type="button" disabled={busy} onClick={() => onDelete(item)} className={`${actionClass} text-rose-700 hover:border-rose-500 dark:text-rose-300`}>
                          <Trash2 aria-hidden="true" className="size-3.5" /> {inherited ? 'Unlink' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableViewport>
      <TablePagination
        label="Question pages" itemName="question" data={data} page={pageNumber} pageSize={pageSize}
        loading={loading} error={error} onPageChange={changePage} onPageSizeChange={changePageSize}
      />
      {selectedQuestion && (
        <QuestionDetailsDialog item={selectedQuestion} voiceAgents={voiceAgents} onClose={() => setSelectedQuestion(null)} />
      )}
    </section>
  );
}
