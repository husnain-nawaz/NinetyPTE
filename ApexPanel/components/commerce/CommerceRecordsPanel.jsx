import { ApexPanelPageHeading } from '../ApexPanelPagePin';
import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { TablePagination, TableViewport } from '../PaginatedTable';
import { TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import PermanentDeleteButton from '../recycle-bin/PermanentDeleteButton';
import RecycleRecordConfirmation from '../recycle-bin/RecycleRecordConfirmation';
import RecycleBinToggle from '../recycle-bin/RecycleBinToggle';
import { recycleAction } from '../recycle-bin/recycleBinStyles';
import useSuccessNotice from '../useSuccessNotice';
import { fieldClass, formatRecordDate, labelClass } from './recordDisplay';

export default function CommerceRecordsPanel({ definition, Editor, Details, canManage, canRecycle }) {
  const { id, title, description, Icon, itemName, addLabel, empty, read, save, columns, editLabel, canEdit, savedMessage } = definition;
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [editor, setEditor] = useState(null);
  const [trashed, setTrashed] = useState(false);
  const [target, setTarget] = useState(null);
  const [detail, setDetail] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [notice, setNotice] = useSuccessNotice();
  const showActions = Details || canRecycle || (canManage && !trashed);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    read({ page, pageSize, trashed, search, status, signal: controller.signal })
      .then((next) => {
        if (!controller.signal.aborted) setData(next);
      })
      .catch((failure) => {
        if (controller.signal.aborted) return;
        setError(failure.status && failure.status < 500 ? failure.message : 'Could not load ' + title.toLowerCase() + '.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, pageSize, read, refresh, search, status, title, trashed]);

  const openEditor = (record = null) => {
    setNotice('');
    setEditor({ record });
  };

  const saveRecord = async (fields, id) => {
    await save(fields, id);
    if (!id) setPage(1);
    setRefresh((current) => current + 1);
    setNotice(savedMessage);
  };

  const RecycleIcon = trashed ? RotateCcw : Trash2;

  return (
    <section aria-labelledby={`${id}-heading`} className="min-w-0 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-theme-accent-soft text-theme-primary dark:bg-zinc-800 dark:text-theme-dark-accent">
            <Icon aria-hidden="true" className="size-5" />
          </div>
          <div>
            <ApexPanelPageHeading id={`${id}-heading`} className="text-xl font-black">{title}</ApexPanelPageHeading>
            <p className="text-sm text-slate-600 dark:text-zinc-400">{description}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {definition.changeTrash && <RecycleBinToggle active={trashed} onClick={() => { setLoading(true); setData(null); setPage(1); setTrashed(!trashed); }} />}
          {canManage && !trashed && <button type="button" aria-haspopup="dialog" onClick={() => openEditor()} className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-theme-primary px-3 py-2 text-xs font-bold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary">
            <Plus aria-hidden="true" className="size-4" />
            {addLabel}
          </button>}
        </div>
      </header>
      {definition.searchPlaceholder && <div className="flex flex-wrap items-end gap-3">
        <label className={`${labelClass} min-w-48 flex-1 sm:max-w-sm`}>
          Search
          <input type="search" className={fieldClass} value={search} placeholder={definition.searchPlaceholder}
            onChange={(event) => { setPage(1); setSearch(event.target.value); }} />
        </label>
        {definition.statuses && <label className={labelClass}>
          Status
          <select className={`${fieldClass} capitalize`} value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}>
            <option value="">All statuses</option>
            {definition.statuses.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>}
      </div>}
      {notice && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 aria-hidden="true" className="size-4" />
          {notice}
        </p>
      )}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#14171c]">
        <TableViewport label={`${title} table`} loading={loading}>
          <table className="w-full min-w-[34rem] text-left text-sm" aria-busy={loading}>
            <thead className="sticky top-0 bg-slate-50 text-xs font-bold text-slate-600 dark:bg-zinc-900 dark:text-zinc-300">
              <tr>
                {columns.map(([label]) => <th key={label} scope="col" className="px-4 py-3">{label}</th>)}
                {showActions && <th scope="col" className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {loading && (!Details || !data?.items.length) && <TableRowsSkeleton cellClassName="h-14 px-4"
                cells={[...columns.map((_, index) => index ? 'h-3 w-3/4' : 'h-4 w-4/5'), ...(showActions ? ['ml-auto size-7'] : [])]} />}
              {(Details || (!loading && !error)) && data?.items.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-zinc-900">
                  {columns.map(([label, getValue]) => <td key={label} className="px-4 py-3">{getValue(row)}</td>)}
                  {showActions && <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {Details && <button type="button" aria-haspopup="dialog" aria-label={`View ${definition.recordLabel(row)}`} title="View details"
                        onClick={() => setDetail(row)} className={`${recycleAction} max-sm:size-11 text-theme-primary dark:text-theme-dark-accent`}>
                        <Eye aria-hidden="true" className="size-4" />
                      </button>}
                      {canManage && !trashed && (!canEdit || canEdit(row)) && (
                        <button
                          type="button"
                          aria-haspopup="dialog"
                          aria-label={editLabel(row)}
                          title="Edit"
                          onClick={() => openEditor(row)}
                          className={`${recycleAction} max-sm:size-11 text-theme-primary dark:text-theme-dark-accent`}
                        >
                          <Pencil aria-hidden="true" className="size-3.5" />
                        </button>
                      )}
                      {canRecycle && <button type="button" aria-haspopup="dialog" onClick={() => setTarget({ row, action: trashed ? 'restore' : 'trash' })}
                        aria-label={`${trashed ? 'Restore' : 'Delete'} ${definition.recordLabel(row)}`}
                        title={trashed ? `Restore · Deleted ${formatRecordDate(row.trashed_at)}` : 'Move to Recycle Bin'}
                        className={`${recycleAction} ${trashed ? 'text-theme-primary dark:text-theme-dark-accent' : 'text-rose-700 dark:text-rose-300'}`}>
                        <RecycleIcon aria-hidden="true" className="size-3.5" />
                      </button>}
                      {canRecycle && trashed && <PermanentDeleteButton label={definition.recordLabel(row)}
                        onClick={() => setTarget({ row, action: 'purge' })} />}
                    </div>
                  </td>}
                </tr>
              ))}
              {!loading && (error || !data?.items.length) && (
                <tr>
                  <td colSpan={columns.length + Number(showActions)} className="px-4 py-10 text-center text-slate-600 dark:text-zinc-400">
                    {error ? (
                      <div role="alert">
                        {error}{' '}
                        <button type="button" onClick={() => setRefresh((current) => current + 1)} className="cursor-pointer font-bold text-theme-primary underline dark:text-theme-dark-accent">Retry</button>
                      </div>
                    ) : trashed ? 'The Recycle Bin is empty.' : empty}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableViewport>
        <TablePagination
          label={`${title} pages`}
          itemName={itemName}
          data={data}
          page={loading ? page : data?.page ?? page}
          pageSize={pageSize}
          loading={loading}
          error={error}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPage(1);
            setPageSize(size);
          }}
        />
      </div>
      {Details && detail && <Details record={detail} canManage={canManage && !trashed} onClose={() => setDetail(null)}
        onEdit={() => { setDetail(null); openEditor(detail); }} onChange={() => { setDetail(null); setRefresh((value) => value + 1); }} />}
      {canManage && editor && <Editor record={editor.record} onSave={saveRecord} onClose={() => setEditor(null)} />}
      {canRecycle && target && <RecycleRecordConfirmation action={target.action} label={definition.recordLabel(target.row)}
        message={definition[`${target.action}Message`]} onClose={() => setTarget(null)} onConfirm={async () => {
          await definition.changeTrash(target.row.id, target.action);
          setLoading(true);
          setRefresh((current) => current + 1);
          setNotice({ restore: 'Record restored.', trash: 'Moved to the Recycle Bin.', purge: 'Record permanently deleted.' }[target.action]);
        }} />}
    </section>
  );
}
