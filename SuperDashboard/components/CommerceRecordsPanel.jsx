import { useEffect, useState } from 'react';
import { Tags, Ticket } from 'lucide-react';
import { fetchDiscountCodes, fetchExamVoucherOrders } from '../services/superAdminApi';
import { TablePagination, TableViewport } from './PaginatedTable';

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
    empty: 'No exam voucher orders yet.',
    read: fetchExamVoucherOrders,
    columns: [
      ['Order', (row) => `#${row.id}`],
      ['Exam', (row) => row.exam_type],
      ['Country', (row) => row.country_code],
      ['User ID', (row) => row.user_id],
      ['Status', (row) => <span className="capitalize">{row.status}</span>],
      ['Ordered', (row) => formatDate(row.created_at)],
    ],
  },
  discounts: {
    title: 'Discounts',
    description: 'Promotional coupon codes',
    Icon: Tags,
    itemName: 'discount code',
    empty: 'No discount codes yet.',
    read: fetchDiscountCodes,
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
  const { title, description, Icon, itemName, empty, read, columns } = views[view];
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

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

  return (
    <section aria-labelledby={`${view}-heading`} className="min-w-0 space-y-4">
      <header className="flex items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-theme-accent-soft text-theme-primary dark:bg-zinc-800 dark:text-theme-dark-accent">
          <Icon aria-hidden="true" className="size-5" />
        </div>
        <div>
          <h1 id={`${view}-heading`} className="text-xl font-black">{title}</h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400">{description}</p>
        </div>
      </header>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#14171c]">
        <TableViewport label={`${title} table`} loading={loading}>
          <table className="w-full min-w-[34rem] text-left text-sm" aria-busy={loading}>
            <thead className="sticky top-0 bg-slate-50 text-xs font-bold text-slate-600 dark:bg-zinc-900 dark:text-zinc-300">
              <tr>
                {columns.map(([label]) => <th key={label} scope="col" className="px-4 py-3">{label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {!loading && !error && data?.items.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-zinc-900">
                  {columns.map(([label, getValue]) => <td key={label} className="px-4 py-3">{getValue(row)}</td>)}
                </tr>
              ))}
              {(loading || error || !data?.items.length) && (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-10 text-center text-slate-600 dark:text-zinc-400">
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
    </section>
  );
}
