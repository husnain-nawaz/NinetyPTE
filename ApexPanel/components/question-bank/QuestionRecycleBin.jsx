import { useEffect, useState } from 'react';
import { Archive, RotateCcw, Trash2, Unlink2 } from 'lucide-react';
import { findPracticeTaskMeta, QUESTION_TRACK_LABELS } from '../../../backend/shared/practiceTasksMeta.js';
import { formatQuestionReference } from '../../../backend/shared/questionReference.js';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { fetchQuestionRecycleBin, updateQuestionRecycleBin } from '../../services/apexPanelApi';
import { TablePagination, TableViewport } from '../PaginatedTable';
import { TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import RecycleBinToggle from '../recycle-bin/RecycleBinToggle';
import QuestionActionButton from './QuestionActionButton';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const buttonClass = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:border-cyan-500 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:opacity-50 dark:border-zinc-700';
const cellClass = 'px-4 py-3 align-top';

export default function QuestionRecycleBin({ track, skill, taskSlug, darkMode, canDelete, onClose, onUpdate }) {
  const [kind, setKind] = useState('deleted');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [notice, setNotice] = useState(null);
  const key = `${kind}/${page}/${pageSize}/${revision}`;
  const loaded = result?.key === key ? result : null;
  const data = loaded?.data;
  const loading = !loaded;
  const unlinked = kind === 'unlinked';
  const restoring = pendingAction?.restore;
  const permanentLabel = unlinked ? 'Permanently Unlink' : 'Permanently Delete';
  const taskTitle = taskSlug ? findPracticeTaskMeta(skill, taskSlug).title : 'All tasks';

  useEffect(() => {
    const request = new AbortController();
    fetchQuestionRecycleBin({ track, kind, skill, taskSlug, page, pageSize, signal: request.signal })
      .then((data) => {
        if (!request.signal.aborted) setResult({ key, data });
      })
      .catch((error) => {
        if (!request.signal.aborted) setResult({ key, error: error.message || 'Could not load the Recycle Bin.' });
      });
    return () => request.abort();
  }, [track, kind, skill, taskSlug, page, pageSize, key]);

  async function apply() {
    if (!pendingAction || busy || !canDelete) return;
    const { entry, restore } = pendingAction;
    setBusy(true);
    setNotice(null);
    try {
      await updateQuestionRecycleBin({ track, kind, id: entry.id, restore });
      setPendingAction(null);
      setNotice({ text: restore ? 'Question restored.' : 'Entry permanently removed.' });
      setRevision((current) => current + 1);
      onUpdate?.();
    } catch (error) {
      setPendingAction(null);
      setNotice({ error: true, text: error.message || 'Could not update the Recycle Bin.' });
      if (error.status === 404) setRevision((current) => current + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="question-recycle-title" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#14171c]">
      <div className="space-y-3 border-b border-slate-200 p-4 dark:border-zinc-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="question-recycle-title" className="flex items-center gap-1.5 text-sm font-extrabold">
              <Archive aria-hidden="true" className="size-4 text-amber-800 dark:text-amber-300" /> Recycle Bin
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400">{QUESTION_TRACK_LABELS[track]} · {taskTitle}</p>
          </div>
          <RecycleBinToggle active backLabel="Back to questions" disabled={busy || Boolean(pendingAction)} onClick={onClose} className={buttonClass} />
        </div>
        <div role="group" aria-label="Recycle Bin status" className="flex gap-2">
          {['unlinked', 'deleted'].map((value) => (
            <button
              type="button"
              key={value}
              disabled={busy || Boolean(pendingAction)}
              aria-pressed={kind === value}
              className={`${buttonClass} aria-pressed:border-cyan-600 aria-pressed:bg-cyan-700 aria-pressed:text-white`}
              onClick={() => { setKind(value); setPage(1); setNotice(null); }}
            >
              {value === 'unlinked' ? 'Unlinked' : 'Deleted'}
            </button>
          ))}
        </div>
        {notice && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? 'text-xs font-semibold text-rose-700 dark:text-rose-300' : 'text-xs font-semibold text-emerald-700 dark:text-emerald-300'}>{notice.text}</p>}
      </div>
      <TableViewport label="Recycled questions" loading={loading}>
        <table className="w-full table-fixed text-left text-xs">
          <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase dark:bg-[#0d0f12]">
            <tr>
              <th scope="col" className={cellClass}>Question</th>
              <th scope="col" className={`${cellClass} hidden w-32 @xl:table-cell`}>Module</th>
              <th scope="col" className={`${cellClass} hidden w-40 @xl:table-cell`}>{unlinked ? 'Unlinked' : 'Deleted'}</th>
              {canDelete && <th scope="col" className="w-28 px-2 py-3 @xl:w-32 @xl:px-4">Actions</th>}
            </tr>
          </thead>
          <tbody aria-busy={loading} className="divide-y divide-slate-200 dark:divide-zinc-800">
            {loading ? <TableRowsSkeleton
              cells={['h-4 w-4/5', 'h-3 w-3/4', 'h-3 w-3/4', ...(canDelete ? ['h-8 w-20'] : [])]}
              columnClassNames={['', 'hidden @xl:table-cell', 'hidden @xl:table-cell']}
              cellClassName={`${cellClass} h-18 @xl:h-14`} /> : data?.items.length ? data.items.map((item) => (
              <tr key={item.id}>
                <th scope="row" className={cellClass}>
                  <span className="[overflow-wrap:anywhere]">{item.title || 'Untitled draft'}</span>
                  <span className="mt-0.5 block font-mono text-[10px] font-normal text-cyan-700 dark:text-cyan-300">
                    {formatQuestionReference({ ...item, id: item.questionId })}
                  </span>
                  <span className="mt-1 block text-[11px] font-normal text-slate-600 @xl:hidden dark:text-zinc-400">
                    <span className="block">{findPracticeTaskMeta(item.skill, item.taskSlug).title}</span>
                    <time dateTime={item.removedAt}>{dateFormat.format(new Date(item.removedAt))}</time>
                  </span>
                </th>
                <td className={`${cellClass} hidden @xl:table-cell`}>{findPracticeTaskMeta(item.skill, item.taskSlug).title}</td>
                <td className={`${cellClass} hidden @xl:table-cell`}>
                  <time dateTime={item.removedAt}>{dateFormat.format(new Date(item.removedAt))}</time>
                </td>
                {canDelete && (
                  <td className="px-2 py-3 align-top @xl:px-4">
                    <div className="flex gap-1.5">
                      <QuestionActionButton
                        label="Restore"
                        icon={RotateCcw}
                        disabled={busy}
                        onClick={() => setPendingAction({ entry: item, restore: true })}
                      />
                      <QuestionActionButton
                        label={permanentLabel}
                        icon={unlinked ? Unlink2 : Trash2}
                        disabled={busy}
                        danger
                        onClick={() => setPendingAction({ entry: item, restore: false })}
                      />
                    </div>
                  </td>
                )}
              </tr>
            )) : (
              <tr>
                <td colSpan={canDelete ? 4 : 3} className="px-4 py-10 text-center text-slate-600 dark:text-zinc-300">
                  {loaded?.error
                    ? <span role="alert">{loaded.error} <button type="button" className="underline" onClick={() => setRevision((current) => current + 1)}>Retry</button></span>
                    : `No ${kind} questions in this module.`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TableViewport>
      <TablePagination
        label="Recycle Bin pages" itemName="question" data={data} page={data?.page || page} pageSize={pageSize}
        loading={loading} error={loaded?.error} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
      />
      <ConfirmDeleteModal
        native
        open={Boolean(canDelete && pendingAction)}
        title={restoring ? (unlinked ? 'Restore Core link?' : 'Restore question?') : `${permanentLabel}?`}
        message={restoring
          ? `Return this ${unlinked ? 'link' : 'question'} to the ${QUESTION_TRACK_LABELS[track]} question bank?`
          : unlinked ? 'Permanently remove this Core link from the Recycle Bin?' : 'Permanently delete this question from the Recycle Bin?'}
        itemLabel={pendingAction?.entry.title || 'Untitled draft'}
        confirmLabel={restoring ? 'Yes, Restore' : permanentLabel}
        confirmIcon={restoring ? RotateCcw : unlinked ? Unlink2 : Trash2}
        busyLabel={restoring ? 'Restoring…' : 'Removing…'}
        busy={busy}
        darkMode={darkMode}
        onCancel={() => setPendingAction(null)}
        onConfirm={apply}
      />
    </section>
  );
}
