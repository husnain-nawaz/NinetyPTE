import { useEffect, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { TablePagination, TableViewport } from '../../components/PaginatedTable';
import { fetchMediaRecycleBin, updateMediaRecycleBin } from '../../services/superAdminApi';
import { formatMediaDate, formatMediaSize, MEDIA_TYPES } from './fileManagerMedia';
import { FILE_PAGE_SIZES } from './useFileManagerPage';

const buttonClass = 'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus-visible:outline-2 disabled:opacity-50';
const cellClass = 'px-4 py-3 align-top';

export default function MediaRecycleBin({ darkMode, onUpdate }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(FILE_PAGE_SIZES[0]);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const key = `${page}/${pageSize}/${revision}`;
  const current = result?.key === key ? result : null;
  const data = current?.data;
  const loading = !current;
  const restoring = pending?.restore;
  const refresh = () => setRevision(version => version + 1);

  useEffect(() => {
    const request = new AbortController();
    fetchMediaRecycleBin({ page, pageSize, signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setResult({ key, data });
    }).catch((error) => {
      if (!request.signal.aborted) setResult({ key, error: error.message || 'Could not load the Recycle Bin.' });
    });
    return () => request.abort();
  }, [page, pageSize, key]);

  async function confirm() {
    if (!pending || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await updateMediaRecycleBin({ id: pending.id, restore: pending.restore });
      setNotice({ text: pending.restore ? 'File restored to File Manager.' : 'File permanently deleted.' });
      onUpdate();
    } catch (error) {
      setNotice({ error: true, text: error.message || 'Could not update the Recycle Bin.' });
    } finally {
      setPending(null);
      setBusy(false);
      refresh();
    }
  }

  return (
    <section aria-labelledby="media-recycle-heading" className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
      <header className="border-b border-slate-200 px-4 py-3 dark:border-zinc-800">
        <h2 id="media-recycle-heading" className="flex items-center gap-2 text-sm font-bold">
          <Trash2 aria-hidden="true" className="size-4 text-teal-700 dark:text-teal-300" /> Recycle Bin
        </h2>
        {notice && <p role={notice.error ? 'alert' : 'status'} className={`mt-2 text-xs font-semibold ${notice.error ? 'text-rose-700 dark:text-rose-300' : 'text-teal-700 dark:text-teal-300'}`}>{notice.text}</p>}
      </header>
      <TableViewport label="Recycled media files" loading={loading}>
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase dark:bg-[#14171c]">
            <tr>
              <th scope="col" className={cellClass}>File</th>
              <th scope="col" className={`${cellClass} hidden @lg:table-cell`}>Moved to bin</th>
              <th scope="col" className={cellClass}>Actions</th>
            </tr>
          </thead>
          <tbody aria-busy={loading} className="divide-y divide-slate-200 dark:divide-zinc-800">
            {data?.items.length ? data.items.map((item) => {
              const name = item.originalName || item.assetKey;
              const purging = Number(item.purging) === 1;
              const moved = formatMediaDate(new Date(item.trashedAt));
              return (
                <tr key={item.id}>
                  <th scope="row" className={cellClass}>
                    <span className="[overflow-wrap:anywhere]">{name}</span>
                    <span className="mt-1 block font-normal text-slate-500 dark:text-zinc-400">
                      {MEDIA_TYPES[item.purpose]?.label} · {formatMediaSize(Number(item.byteSize) || 0)}
                    </span>
                    <time dateTime={item.trashedAt} className="mt-1 block font-normal text-slate-500 @lg:hidden dark:text-zinc-400">{moved}</time>
                    {purging && <span className="mt-1 block text-amber-700 dark:text-amber-300">Permanent deletion started</span>}
                  </th>
                  <td className={`${cellClass} hidden @lg:table-cell`}><time dateTime={item.trashedAt}>{moved}</time></td>
                  <td className={cellClass}>
                    <div className="flex flex-wrap gap-2">
                      {!purging && <button type="button" disabled={busy} onClick={() => setPending({ id: item.id, name, restore: true })} className={`${buttonClass} border-slate-200 text-teal-700 hover:border-teal-500 focus-visible:outline-teal-600 dark:border-zinc-700 dark:text-teal-300`}>
                        <RotateCcw aria-hidden="true" className="size-3.5" /> Restore
                      </button>}
                      <button type="button" disabled={busy} onClick={() => setPending({ id: item.id, name, restore: false })} className={`${buttonClass} border-rose-200 text-rose-700 hover:border-rose-500 focus-visible:outline-rose-600 dark:border-rose-900 dark:text-rose-300`}>
                        <Trash2 aria-hidden="true" className="size-3.5" /> {purging ? 'Retry permanent delete' : 'Delete permanently'}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            }) : (
              <tr><td colSpan={3} className="px-4 py-10 text-center text-slate-600 dark:text-zinc-300">
                {loading ? 'Loading files…' : current.error ? (
                  <span role="alert">{current.error} <button type="button" onClick={refresh} className="font-semibold underline">Retry</button></span>
                ) : 'The Recycle Bin is empty.'}
              </td></tr>
            )}
          </tbody>
        </table>
      </TableViewport>
      <TablePagination
        label="Recycle Bin pages" itemName="file" data={data} page={data?.page ?? page} pageSize={pageSize}
        pageSizeOptions={FILE_PAGE_SIZES} pageSizeLabel="Files per page" loading={loading} error={current?.error}
        onPageChange={setPage} onPageSizeChange={size => { setPageSize(size); setPage(1); }}
      />
      <ConfirmDeleteModal
        native open={Boolean(pending)} darkMode={darkMode} primary={restoring}
        title={restoring ? 'Restore file?' : 'Permanently delete file?'}
        message={restoring ? 'Return this file to File Manager?' : 'Delete this file from storage? Existing links to the file will stop working.'}
        itemLabel={pending?.name} confirmLabel={restoring ? 'Restore file' : 'Delete permanently'}
        confirmIcon={restoring ? RotateCcw : Trash2} busyLabel={restoring ? 'Restoring…' : 'Deleting…'}
        busy={busy} onCancel={() => setPending(null)} onConfirm={confirm}
      />
    </section>
  );
}
