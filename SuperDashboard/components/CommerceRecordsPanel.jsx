import { useEffect, useState } from 'react';
import { CheckCircle2, Pencil, Plus, Tags, Ticket } from 'lucide-react';
import { fetchDiscountCodes, fetchExamVoucherOrders, saveDiscountCode, saveExamVoucherOrder } from '../services/superAdminApi';
import CommerceRecordEditor from './CommerceRecordEditor';
import { TablePagination, TableViewport } from './PaginatedTable';
import useSuccessNotice from './useSuccessNotice';

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function formatDate(value) {
  const parsed = value ? new Date(value) : null;
  return parsed && Number.isFinite(parsed.getTime()) ? date.format(parsed) : '—';
}

const views = {
  vouchers: {
    title: 'Vouchers',
    description: 'PTE exam voucher orders',
    Icon: Ticket,
    itemName: 'voucher order',
    addLabel: 'Add Voucher',
    empty: 'No exam voucher orders yet.',
    read: fetchExamVoucherOrders,
    save: saveExamVoucherOrder,
    columns: [
      ['Order', (row) => `#${row.id}`],
      ['Exam', (row) => row.exam_type],
      ['Country', (row) => row.country_code],
      ['User ID', (row) => row.user_id],
      ['Savings', (row) => `PKR ${number.format(row.discount_pkr)}`],
      ['Status', (row) => <span className="capitalize">{row.status}</span>],
      ['Ordered', (row) => formatDate(row.created_at)],
    ],
  },
  discounts: {
    title: 'Discounts',
    description: 'Promotional coupon codes',
    Icon: Tags,
    itemName: 'discount code',
    addLabel: 'Create Discount',
    empty: 'No discount codes yet.',
    read: fetchDiscountCodes,
    save: saveDiscountCode,
    columns: [
      ['Code', (row) => <code className="font-bold">{row.code}</code>],
      ['Discount', (row) => `${number.format(row.discount_value)}${row.discount_type === 'percent' ? '%' : ' fixed'}`],
      ['Uses', (row) => row.max_uses == null ? `${row.used_count} / unlimited` : `${row.used_count} / ${row.max_uses}`],
      ['Expires', (row) => formatDate(row.expires_at)],
      ['Status', (row) => Number(row.is_active) === 1 ? 'Enabled' : 'Paused'],
    ],
  },
};

export default function CommerceRecordsPanel({ view }) {
  const { title, description, Icon, itemName, addLabel, empty, read, save, columns } = views[view];
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [editor, setEditor] = useState(null);
  const [notice, setNotice] = useSuccessNotice();

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    read({ page, pageSize, signal: controller.signal })
      .then((next) => {
        if (!controller.signal.aborted) setData(next);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, pageSize, read, refresh]);

  const openEditor = (record = null) => {
    setNotice('');
    setEditor({ record });
  };

  const saveRecord = async (fields, id) => {
    await save(fields, id);
    if (!id) setPage(1);
    setRefresh((current) => current + 1);
    setNotice(`${view === 'vouchers' ? 'Voucher order' : 'Discount code'} saved.`);
  };

  return (
    <section aria-labelledby={`${view}-heading`} className="min-w-0 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-theme-accent-soft text-theme-primary dark:bg-zinc-800 dark:text-theme-dark-accent">
            <Icon aria-hidden="true" className="size-5" />
          </div>
          <div>
            <h1 id={`${view}-heading`} className="text-xl font-black">{title}</h1>
            <p className="text-sm text-slate-600 dark:text-zinc-400">{description}</p>
          </div>
        </div>
        <button type="button" aria-haspopup="dialog" onClick={() => openEditor()} className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-theme-primary px-3 py-2 text-xs font-bold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary">
          <Plus aria-hidden="true" className="size-4" />
          {addLabel}
        </button>
      </header>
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
                <th scope="col" className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {!loading && !error && data?.items.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-zinc-900">
                  {columns.map(([label, getValue]) => <td key={label} className="px-4 py-3">{getValue(row)}</td>)}
                  <td className="px-4 py-3 text-right">
                    {(view === 'discounts' || ['pending', 'issued'].includes(row.status)) ? (
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        aria-label={view === 'vouchers' ? `Edit voucher order ${row.id}` : `Edit discount code ${row.code}`}
                        title="Edit"
                        onClick={() => openEditor(row)}
                        className="inline-grid size-8 cursor-pointer place-items-center rounded-lg border border-slate-200 text-theme-primary hover:bg-theme-accent-soft focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:text-theme-dark-accent dark:hover:bg-zinc-800"
                      >
                        <Pencil aria-hidden="true" className="size-3.5" />
                      </button>
                    ) : '—'}
                  </td>
                </tr>
              ))}
              {(loading || error || !data?.items.length) && (
                <tr>
                  <td colSpan={columns.length + 1} className="px-4 py-10 text-center text-slate-600 dark:text-zinc-400">
                    {loading ? <span role="status">Loading {title.toLowerCase()}…</span> : error ? (
                      <div role="alert">
                        {error}{' '}
                        <button type="button" onClick={() => setRefresh((current) => current + 1)} className="cursor-pointer font-bold text-theme-primary underline dark:text-theme-dark-accent">Retry</button>
                      </div>
                    ) : empty}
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
      {editor && <CommerceRecordEditor view={view} record={editor.record} onSave={saveRecord} onClose={() => setEditor(null)} />}
    </section>
  );
}
