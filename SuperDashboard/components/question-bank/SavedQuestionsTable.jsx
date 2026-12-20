import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarRange, Copy, Edit3, FileText, Link2, RefreshCw, Search, Trash2, Unlink2, X } from 'lucide-react';
import AudioWaveformPlayer from '../../../PTEDashboard/shared/history/AudioWaveformPlayer';
import { TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { findPracticeTaskMeta, getPracticeSkillGroupsForTrack, QUESTION_TRACK_LABELS } from '../../../backend/shared/practiceTasksMeta.js';
import { formatQuestionReference } from '../../../backend/shared/questionReference.js';
import { supportsBothQuestionTracks } from '../../../backend/modules/question-bank/questionTracks.js';
import { TablePagination, TableViewport } from '../PaginatedTable';
import QuestionActionButton from './QuestionActionButton';

const FILTERS = [
  { key: 'difficulty', label: 'Difficulty', options: [['', 'All difficulties'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Difficult']] },
  { key: 'status', label: 'Status', options: [['', 'All statuses'], ['draft', 'Draft'], ['active', 'Published']] },
  { key: 'prediction', label: 'Prediction', options: [['', 'All questions'], ['prediction', 'Predictions'], ['standard', 'Non-predictions']] },
];
const cardClass = 'overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#14171c]';
const controlClass = 'block w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-cyan-500 dark:border-zinc-700 dark:bg-[#0d0f12]';
const actionClass = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:border-cyan-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700';
const toggleClass = `${actionClass} aria-pressed:border-cyan-500 aria-pressed:bg-cyan-50 aria-pressed:text-cyan-800 dark:aria-pressed:bg-cyan-950/50 dark:aria-pressed:text-cyan-200`;
const columnClass = 'px-3 py-3 align-top sm:px-4';
const detailColumnClass = `${columnClass} hidden @4xl:table-cell`;
const actionColumnClass = 'w-28 px-2 py-3 align-top @xl:w-[17rem] @xl:px-3';
const loadingCellClass = 'h-16 px-3 sm:px-4 nth-2:hidden nth-3:hidden nth-4:hidden nth-5:hidden nth-6:hidden @4xl:nth-2:table-cell @4xl:nth-3:table-cell @4xl:nth-4:table-cell @4xl:nth-5:table-cell @4xl:nth-6:table-cell';
const badgeClass = 'inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold';
const createdDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const QUESTION_ROW_PLACEHOLDERS = ['h-5 w-4/5', 'h-4 w-4/5', 'h-5 w-3/4 rounded-md', 'h-4 w-2/3', 'h-5 w-3/4 rounded-md', 'h-4 w-2/3', 'h-6 w-4/5'];
const COLUMNS = [
  ['Question', columnClass], ['Task', `${detailColumnClass} w-[16%]`], ['Tracks', `${detailColumnClass} w-[12%]`],
  ['Difficulty', `${detailColumnClass} w-[9%]`], ['Status', `${detailColumnClass} w-[10%]`],
  ['Prediction', `${detailColumnClass} w-[10%]`], ['Actions', actionColumnClass],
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
  tableRef, fillHeight, track, taskScope, onTaskChange, filters, onFilterChange, onDateRangeChange, onClearFilters,
  questionCode, onClearQuestionCode, page, busy, onEdit, onInherit, onUnlink, onDelete, onOpenRecycleBin, voiceAgents,
}) {
  const [selectedQuestion, setSelectedQuestion] = useState(null);
  const [showDateRange, setShowDateRange] = useState(false);
  const dateRangeId = useId();
  const { items, data, loading, error, pageNumber, pageSize, changePage, changePageSize, refresh } = page;
  const focusedQuestion = items.find((item) => item.questionCode === questionCode);
  const { dateOrder, dateFrom, dateThrough, duplicatesOnly, ...otherFilters } = filters;
  const hasDateRange = Boolean(dateFrom || dateThrough);
  const hasFilters = dateOrder !== 'newest' || hasDateRange || duplicatesOnly || Object.values(otherFilters).some(Boolean);
  const colSpan = COLUMNS.length;

  function applyDateRange(event) {
    event.preventDefault();
    const { dateFrom: from, dateThrough: through } = event.currentTarget.elements;
    if (from.value && through.value && new Date(from.value) > new Date(through.value)) {
      through.setCustomValidity('Choose an end time on or after the start time.');
      through.reportValidity();
      return;
    }
    onDateRangeChange(from.value, through.value);
  }

  return (
    <section ref={tableRef} aria-labelledby="saved-questions-heading" className={`${cardClass} ${fillHeight ? 'lg:flex lg:min-h-min lg:flex-1 lg:flex-col' : ''}`}>
      <div className="space-y-3 border-b border-slate-200 p-4 dark:border-zinc-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="saved-questions-heading" className="text-sm font-extrabold">Saved {QUESTION_TRACK_LABELS[track]} Questions</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={duplicatesOnly} className={toggleClass} onClick={() => {
              if (questionCode && !duplicatesOnly) onClearQuestionCode();
              onFilterChange('duplicatesOnly', !duplicatesOnly);
            }}>
              <Copy aria-hidden="true" className="size-3.5" /> Duplicates
            </button>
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
              {getPracticeSkillGroupsForTrack(track).map(({ skill, label, tasks }) => (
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
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Sort by creation date and time" className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold">Created</span>
            <button type="button" aria-pressed={dateOrder === 'newest'} className={toggleClass} onClick={() => onFilterChange('dateOrder', 'newest')}>
              <ArrowDown aria-hidden="true" className="size-3.5" /> Newest first
            </button>
            <button type="button" aria-pressed={dateOrder === 'oldest'} className={toggleClass} onClick={() => onFilterChange('dateOrder', 'oldest')}>
              <ArrowUp aria-hidden="true" className="size-3.5" /> Oldest first
            </button>
          </div>
          <button type="button" aria-expanded={showDateRange} aria-controls={dateRangeId}
            className={`${actionClass} ${hasDateRange ? 'border-cyan-500 text-cyan-700 dark:border-cyan-500 dark:text-cyan-200' : ''}`}
            onClick={() => setShowDateRange((visible) => !visible)}>
            <CalendarRange aria-hidden="true" className="size-3.5" /> Date range
          </button>
        </div>
        <div id={dateRangeId} hidden={!showDateRange}>
          <form key={`${dateFrom}|${dateThrough}`} onSubmit={applyDateRange} aria-label="Filter by creation date and time"
            onChange={(event) => event.currentTarget.elements.dateThrough.setCustomValidity('')}
            className="flex flex-wrap items-end gap-2.5 rounded-lg border border-slate-200 p-3 dark:border-zinc-700">
            <label className="min-w-0 space-y-1">
              <span className="text-xs font-semibold">From (local time)</span>
              <input type="datetime-local" name="dateFrom" defaultValue={dateFrom} className={controlClass} />
            </label>
            <label className="min-w-0 space-y-1">
              <span className="text-xs font-semibold">Through (local time)</span>
              <input type="datetime-local" name="dateThrough" defaultValue={dateThrough} className={controlClass} />
            </label>
            <button type="submit" className={actionClass}>Apply dates</button>
            <button type="button" disabled={!hasDateRange} className={actionClass} onClick={() => onDateRangeChange('', '')}>Clear dates</button>
          </form>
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
      <TableViewport label="Saved questions table" loading={loading} fillHeight={fillHeight}>
        <table className="w-full table-fixed text-left text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-slate-600 dark:bg-[#0d0f12] dark:text-zinc-400">
            <tr>{COLUMNS.map(([label, className]) => <th key={label} scope="col" className={className}>{label}</th>)}</tr>
          </thead>
          <tbody aria-busy={loading} className="divide-y divide-slate-200 dark:divide-zinc-800">
            {loading ? (
              <TableRowsSkeleton cells={QUESTION_ROW_PLACEHOLDERS} cellClassName={loadingCellClass} count={Math.min(pageSize, data?.items.length || 6)} />
            ) : !items.length ? (
              <tr>
                <td colSpan={colSpan} className="px-4 py-10 text-center text-slate-500 dark:text-zinc-400">
                  {error ? <span role="alert" className="font-semibold text-rose-700 dark:text-rose-300">{error}</span> : duplicatesOnly ? 'No duplicate questions match this view.' : 'No questions match this view.'}
                </td>
              </tr>
            ) : items.map((item) => {
              const task = findPracticeTaskMeta(item.skill, item.taskSlug);
              const tracks = item.tracks || [item.track || track];
              const title = item.title || 'Untitled draft';
              const createdAt = item.createdAt && new Date(item.createdAt);
              const inherited = track === 'core' && item.inheritedByCore;
              const shareable = supportsBothQuestionTracks(item.skill, item.taskSlug);
              const linked = shareable && tracks.includes('academic') && tracks.includes('core');
              const linkRestriction = linked ? 'Already linked to PTE Core. Unlink it first.'
                : item.coreInRecycleBin ? 'Restore the Core entry from the Recycle Bin.'
                  : track === 'core' ? 'This question is already in PTE Core.'
                    : !item.isActive ? 'Publish the Academic question before linking it.' : '';
              const difficulty = item.difficulty === 'hard' ? 'Difficult' : item.difficulty;
              const trackBadges = (
                <>
                  {tracks.map((id) => <span key={id} className={`${badgeClass} bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-200`}>{QUESTION_TRACK_LABELS[id]}</span>)}
                  {item.coreInRecycleBin && <span className={`${badgeClass} bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300`}>In Core Recycle Bin</span>}
                </>
              );
              const statusBadge = (
                <span className={`${badgeClass} ${item.isActive
                  ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                  : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200'}`}>
                  {item.isActive ? 'Published' : 'Draft'}
                </span>
              );
              return (
                <tr key={item.id} className="h-16 transition-colors hover:bg-slate-50 dark:hover:bg-zinc-800/50">
                  <th scope="row" className={`${columnClass} max-w-64 font-normal`}>
                    <div className="font-bold [overflow-wrap:anywhere]">{title}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-cyan-700 dark:text-cyan-300">{formatQuestionReference(item)}</div>
                    {createdAt && Number.isFinite(createdAt.getTime()) && (
                      <div className="mt-0.5 text-[11px] text-slate-600 dark:text-zinc-400">
                        <time dateTime={createdAt.toISOString()}>{createdDateFormat.format(createdAt)}</time>
                      </div>
                    )}
                    {item.duplicateCount > 1 && (
                      <span className={`${badgeClass} mt-1 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-200`}>{item.duplicateCount} matching questions</span>
                    )}
                    <div className="mt-1.5 space-y-1 text-[11px] text-slate-600 @4xl:hidden dark:text-zinc-400">
                      <div>{task.title}</div>
                      <div className="flex flex-wrap gap-1">{trackBadges}{statusBadge}</div>
                      {(difficulty || item.isPrediction) && (
                        <div className="flex flex-wrap gap-x-2">
                          {difficulty && <span className="capitalize">{difficulty}</span>}
                          {item.isPrediction && <span>{item.predictionMonth ? `Prediction · ${item.predictionMonth}` : 'Prediction'}</span>}
                        </div>
                      )}
                    </div>
                  </th>
                  <td className={detailColumnClass}>
                    <span className="font-medium">{task.title}</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500 dark:text-zinc-400">{task.skillLabel}</span>
                  </td>
                  <td className={detailColumnClass}><div className="flex flex-wrap gap-1">{trackBadges}</div></td>
                  <td className={`${detailColumnClass} capitalize`}>{difficulty || '—'}</td>
                  <td className={detailColumnClass}>{statusBadge}</td>
                  <td className={detailColumnClass}>{item.isPrediction ? item.predictionMonth || 'Yes' : '—'}</td>
                  <td className={actionColumnClass}>
                    <div className="flex flex-wrap gap-1.5">
                      <QuestionActionButton label="Details" icon={FileText} aria-haspopup="dialog" aria-label={`Details for ${title}`} onClick={() => setSelectedQuestion(item)} />
                      <QuestionActionButton label={inherited ? 'Edit source' : 'Edit'} icon={Edit3} disabled={busy} onClick={() => onEdit(item)} />
                      {shareable && <QuestionActionButton
                        label="Link to PTE Core"
                        icon={Link2}
                        aria-haspopup={linkRestriction ? undefined : 'dialog'}
                        disabled={busy}
                        restrictedReason={linkRestriction}
                        onClick={() => onInherit(item)}
                      />}
                      {onDelete && (
                        <QuestionActionButton
                          label="Delete"
                          icon={Trash2}
                          aria-haspopup={linked ? undefined : 'dialog'}
                          disabled={busy}
                          restrictedReason={linked ? 'Unlink this question from PTE Core before deleting it.' : undefined}
                          danger
                          onClick={() => onDelete(item)}
                        />
                      )}
                      {linked && onUnlink && (
                        <QuestionActionButton label="Unlink from PTE Core" icon={Unlink2} aria-haspopup="dialog" disabled={busy} danger onClick={() => onUnlink(item)} />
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
