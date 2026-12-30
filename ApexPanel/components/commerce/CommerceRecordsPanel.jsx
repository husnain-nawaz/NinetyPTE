import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, Pencil, Plus, RotateCcw, Search, Ticket, Trash2, X } from 'lucide-react';
import VoucherStatus from '../../../frontend/src/components/common/VoucherStatus';
import { voucherStatusLabel } from '../../../frontend/src/components/common/voucherStatusLabel';
import { ListRowsSkeleton, TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { TablePagination, TableViewport } from '../PaginatedTable';
import RecycleRecordConfirmation from '../recycle-bin/RecycleRecordConfirmation';
import RecycleBinToggle from '../recycle-bin/RecycleBinToggle';
import useSuccessNotice from '../useSuccessNotice';
import { recordIconButton, recordPrimaryButton } from './recordDisplay';

const filterButton = 'inline-flex min-h-10 cursor-pointer items-center rounded-lg px-3 text-xs font-bold focus-visible:outline-2 focus-visible:outline-theme-primary max-sm:min-h-11';
const rowIconButton = `${recordIconButton} @3xl:size-9`;
const rowTextButton = 'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-theme-primary @3xl:min-h-9';
const destructive = 'text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10';

function OpenRecordButton({ label, onClick }) {
  return <button type="button" aria-haspopup="dialog" aria-label={`View ${label}`} title="View details" onClick={onClick} className={rowIconButton}>
    <Eye aria-hidden="true" className="size-4" />
  </button>;
}

function RecordActions({ row, definition, onDetails, onEdit, onRecycle, trashed }) {
  if (!onDetails && !onEdit && !onRecycle) return null;
  const label = definition.recordLabel(row);
  return <div className="flex flex-wrap items-center justify-end gap-1">
    {onDetails && <OpenRecordButton label={label} onClick={onDetails} />}
    {onEdit && <button type="button" aria-haspopup="dialog" aria-label={definition.editLabel(row)} title="Manage voucher" onClick={onEdit} className={rowIconButton}>
      <Pencil aria-hidden="true" className="size-4" />
    </button>}
    {onRecycle && (trashed ? <>
      <button type="button" aria-haspopup="dialog" aria-label={`Restore ${label}`} onClick={() => onRecycle('restore')} className={`${rowTextButton} text-theme-secondary hover:bg-theme-accent-soft dark:text-theme-dark-accent dark:hover:bg-white/10`}>
        <RotateCcw aria-hidden="true" className="size-4" /> Restore
      </button>
      <button type="button" aria-haspopup="dialog" aria-label={`Delete ${label} permanently`} onClick={() => onRecycle('purge')} className={`${rowTextButton} ${destructive}`}>Delete permanently</button>
    </> : <button type="button" aria-haspopup="dialog" aria-label={`Move ${label} to Recycle Bin`} onClick={() => onRecycle('trash')} className={`${rowTextButton} ${destructive}`}>
      <Trash2 aria-hidden="true" className="size-4" /> Move to bin
    </button>)}
  </div>;
}

function ResultMessage({ error, empty, onRetry }) {
  const Icon = error ? AlertCircle : Ticket;
  return <div className="flex min-h-40 flex-col items-center justify-center gap-2 px-4 py-7 text-center">
    <span className="grid size-11 place-items-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-300">
      <Icon aria-hidden="true" className="size-5" />
    </span>
    {error ? <p role="alert" className="text-sm text-slate-700 dark:text-zinc-300">{error} <button type="button" onClick={onRetry}
      className="min-h-11 cursor-pointer px-2 font-bold text-theme-secondary underline underline-offset-2 dark:text-theme-dark-accent">Retry</button></p>
      : <p className="text-sm font-semibold text-slate-600 dark:text-zinc-400">{empty}</p>}
  </div>;
}

export default function CommerceRecordsPanel({ definition, Editor, Details, canManage, canRecycle }) {
  const { id, title, description, itemName, addLabel, empty, read, save, columns, getStatus, canEdit, savedMessage } = definition;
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
  const rows = data?.items ?? [];

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    read({ page, pageSize, trashed, search, status, signal: controller.signal })
      .then((next) => { if (!controller.signal.aborted) setData(next); })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.status && failure.status < 500 ? failure.message : `Could not load ${title.toLowerCase()}.`);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, pageSize, read, refresh, search, status, title, trashed]);

  function openEditor(record = null) {
    setNotice('');
    setEditor({ record });
  }

  function reload() {
    setLoading(true);
    setRefresh((current) => current + 1);
  }

  function updateSearch(value) {
    setPage(1);
    setSearch(value);
  }

  async function saveRecord(fields, recordId) {
    await save(fields, recordId);
    if (!recordId) setPage(1);
    reload();
    setNotice(savedMessage);
  }

  function renderActions(row, showDetails) {
    return <RecordActions row={row} definition={definition} trashed={trashed} onDetails={showDetails ? () => setDetail(row) : undefined}
      onEdit={canManage && !trashed && canEdit(row) ? () => openEditor(row) : undefined}
      onRecycle={canRecycle ? (action) => setTarget({ row, action }) : undefined} />;
  }

  const message = !loading && (error || !rows.length)
    ? <ResultMessage error={error} empty={trashed ? 'The Recycle Bin is empty.' : empty} onRetry={reload} /> : null;
  const [, mainValue] = columns[0];

  return (
    <section aria-labelledby={`${id}-heading`} className="@container min-w-0 [&>nav>div:last-child]:flex-wrap">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5 sm:py-5">
        <div>
          <h2 id={`${id}-heading`} className="text-lg font-extrabold tracking-tight text-slate-950 sm:text-xl dark:text-white">{trashed ? 'Recycle Bin' : title}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">{trashed ? 'Archived Pearson voucher orders' : description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && !trashed && <button type="button" aria-haspopup="dialog" onClick={() => openEditor()} className={recordPrimaryButton}>
            <Plus aria-hidden="true" className="size-4.5" />{addLabel}
          </button>}
          {definition.changeTrash && <RecycleBinToggle active={trashed} onClick={() => { setLoading(true); setData(null); setPage(1); setTrashed(!trashed); }}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800" />}
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-slate-100 px-4 py-2.5 sm:px-5 dark:border-zinc-800">
        <div className="relative min-w-0 basis-full @3xl:max-w-76 @3xl:basis-auto @3xl:grow">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500 dark:text-zinc-400" />
          <input type="search" aria-label={`Search ${title.toLowerCase()}`} className={`min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 text-sm text-slate-950 outline-offset-2 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-theme-primary [&::-webkit-search-cancel-button]:hidden dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:placeholder:text-zinc-400 ${search ? 'pr-11' : 'pr-3'}`}
            value={search} placeholder={definition.searchPlaceholder} onChange={(event) => updateSearch(event.target.value)} />
          {search && <button type="button" aria-label="Clear search" onClick={() => updateSearch('')} className={`${recordIconButton} absolute inset-y-0 right-0`}><X aria-hidden="true" className="size-4" /></button>}
        </div>
        {definition.statuses && <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1">
          {['', ...definition.statuses].map((value) => <button key={value} type="button" aria-pressed={status === value}
            onClick={() => { setPage(1); setStatus(value); }} className={`${filterButton} ${status === value
              ? 'bg-theme-accent-soft text-theme-secondary dark:bg-white/10 dark:text-theme-dark-accent'
              : 'text-slate-600 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800'}`}>
            {value ? voucherStatusLabel(value) : 'All statuses'}
          </button>)}
        </div>}
      </div>
      {notice && <p role="status" className="m-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">
        <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />{notice}
      </p>}
      <div className="@3xl:hidden" aria-busy={loading}>
        {loading && !rows.length && <ListRowsSkeleton label={`Loading ${title.toLowerCase()}`} className="px-3" />}
        {rows.length > 0 && <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
          {rows.map((row) => <li key={row.id} className="space-y-3 px-4 py-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1 text-sm font-semibold">{mainValue(row)}</div><VoucherStatus status={getStatus(row)} />
              <OpenRecordButton label={definition.recordLabel(row)} onClick={() => setDetail(row)} />
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs sm:grid-cols-3">
              {columns.slice(1).map(([label, getValue]) => <div key={label} className="min-w-0">
                <dt className="text-slate-600 dark:text-zinc-400">{label}</dt><dd className="mt-1 font-medium wrap-anywhere">{getValue(row)}</dd>
              </div>)}
            </dl>
            {renderActions(row, false)}
          </li>)}
        </ul>}
        {message}
      </div>
      <TableViewport label={`${title} table`} loading={loading} fitContent className="hidden @3xl:block">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-bold text-slate-600 dark:bg-zinc-900 dark:text-zinc-300">
            <tr>
              {columns.map(([label]) => <th key={label} scope="col" className="px-3 py-3 first:pl-5">{label}</th>)}
              <th scope="col" className="px-3 py-3">Status</th><th scope="col" className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
            {loading && !rows.length && <TableRowsSkeleton cellClassName="h-14 px-3 first:pl-5" cells={[...columns.map(() => 'h-3 w-3/4'), 'h-5 w-20', 'ml-auto size-7']} />}
            {rows.map((row) => <tr key={row.id} className="hover:bg-slate-50/80 dark:hover:bg-zinc-900/80">
              {columns.map(([label, getValue]) => <td key={label} className="px-3 py-3 first:pl-5">{getValue(row)}</td>)}
              <td className="px-3 py-3"><VoucherStatus status={getStatus(row)} /></td>
              <td className="px-3 py-2">{renderActions(row, true)}</td>
            </tr>)}
            {message && <tr><td colSpan={columns.length + 2}>{message}</td></tr>}
          </tbody>
        </table>
      </TableViewport>
      <TablePagination label={`${title} pages`} itemName={itemName} data={data} page={loading ? page : data?.page ?? page}
        pageSize={pageSize} loading={loading} error={error} onPageChange={setPage} hideSinglePage
        onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
      {detail && <Details record={detail} canManage={canManage && !trashed} onClose={() => setDetail(null)}
        onEdit={() => { setDetail(null); openEditor(detail); }} onChange={() => { setDetail(null); reload(); }} />}
      {canManage && editor && <Editor record={editor.record} onSave={saveRecord} onClose={() => setEditor(null)} />}
      {canRecycle && target && <RecycleRecordConfirmation action={target.action} label={definition.recordLabel(target.row)}
        message={definition[`${target.action}Message`]} onClose={() => setTarget(null)} onConfirm={async () => {
          await definition.changeTrash(target.row.id, target.action);
          reload();
          setNotice({ restore: 'Record restored.', trash: 'Moved to the Recycle Bin.', purge: 'Record permanently deleted.' }[target.action]);
        }} />}
    </section>
  );
}
