import { ApexPanelPageHeading } from '../ApexPanelPagePin';
import { formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { useEffect, useRef, useState } from 'react';
import { CalendarDays, RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-react';
import { TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import AdminDateRangePicker from '../AdminDateRangePicker';
import { formatCalendarRange } from '../adminCalendarDates';
import { TablePagination, TableViewport } from '../PaginatedTable';
import PermanentDeleteButton from '../recycle-bin/PermanentDeleteButton';
import RecycleRecordConfirmation from '../recycle-bin/RecycleRecordConfirmation';
import RecycleBinToggle from '../recycle-bin/RecycleBinToggle';
import { recycleAction } from '../recycle-bin/recycleBinStyles';
import useSuccessNotice from '../useSuccessNotice';
import PaymentAnalytics from './PaymentAnalytics';
import PaymentDetailsDialog from './PaymentDetailsDialog';
import { changePaymentTrash, fetchAdminPayments } from './paymentsApi';
import {
  formatAmount, formatPaymentDate, formatProvider, paymentButton, paymentInput, paymentStatuses, paymentSurface,
} from './paymentDisplay';

const initialFilters = { search: '', status: '', provider: '', currency: '', dateFrom: '', dateThrough: '' };
const columns = ['Transaction', 'Customer', 'Amount', 'Source', 'Status', 'Recorded at (UTC)'];
const transactionPlaceholders = ['h-4 w-3/4', 'h-4 w-4/5', 'h-4 w-3/4', 'h-4 w-3/4', 'h-6 w-16 max-w-full', 'h-3 w-4/5'];
const fieldLabel = 'block space-y-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-300';
const actionMessages = {
  restore: { confirmation: 'This transaction will return to the main list with its recorded status.', notice: 'Transaction restored.' },
  trash: { confirmation: 'This hides the transaction from the main list. Its status and contribution to reports will be kept.', notice: 'Transaction moved to the Recycle Bin.' },
  purge: { confirmation: 'This permanently deletes the transaction and removes it from payment reports.', notice: 'Transaction permanently deleted.' },
};

function TransactionRow({ payment, trashed, canRecycle, loading, onOpen, onRecycle, onPurge }) {
  const status = paymentStatuses[payment.status];
  const RecycleIcon = trashed ? RotateCcw : Trash2;
  const fallbackCustomer = payment.customer?.accountNumber ? `Account ${formatAccountNumber(payment.customer.accountNumber)}` : 'Account unavailable';
  return (
    <tr className="hover:bg-slate-50 dark:hover:bg-zinc-900/70">
      <th scope="row" className="px-3 py-3 text-left">
        <button
          type="button"
          aria-label={'View payment #' + payment.id}
          aria-haspopup="dialog"
          disabled={loading}
          onClick={onOpen}
          className="cursor-pointer rounded-sm font-bold text-cyan-800 underline decoration-cyan-600/50 underline-offset-2 tabular-nums hover:decoration-current focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-cyan-300"
        >
          #{payment.id}
        </button>
        <span className="block truncate text-xs font-normal text-slate-600 dark:text-zinc-400" title={payment.planName || payment.planCode}>{payment.planName || payment.planCode}</span>
      </th>
      <td className="px-3 py-3">
        <span className="block truncate font-medium" title={payment.customer?.name}>{payment.customer?.name || fallbackCustomer}</span>
        {payment.customer?.email && <span className="block truncate text-xs text-slate-600 dark:text-zinc-400" title={payment.customer.email}>{payment.customer.email}</span>}
      </td>
      <td className="break-words px-3 py-3 font-semibold tabular-nums">{formatAmount(payment.amount, payment.currency)}</td>
      <td className="px-3 py-3">
        <span className="block truncate font-medium" title={formatProvider(payment.provider)}>{formatProvider(payment.provider)}</span>
        {payment.providerReference && (
          <span className="block truncate font-mono text-xs text-slate-600 dark:text-zinc-400" title={payment.providerReference}>{payment.providerReference}</span>
        )}
      </td>
      <td className="px-3 py-3">
        <span className={'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ' + (status?.style || '')}>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
          {status?.label || payment.status}
        </span>
      </td>
      <td className="px-3 py-3 text-xs text-slate-600 dark:text-zinc-400">{formatPaymentDate(payment.createdAt)}</td>
      {canRecycle && <td className="px-3 py-3 text-right">
        <div className="flex justify-end gap-1">
          <button type="button" className={`${recycleAction} ${trashed ? 'text-cyan-800 dark:text-cyan-300' : 'text-rose-700 dark:text-rose-300'}`}
            aria-label={`${trashed ? 'Restore' : 'Delete'} payment #${payment.id}`} aria-haspopup="dialog"
            title={trashed ? `Restore · Deleted ${formatPaymentDate(payment.trashedAt)}` : 'Move to Recycle Bin'} disabled={loading} onClick={onRecycle}>
            <RecycleIcon aria-hidden="true" className="size-4" />
          </button>
          {trashed && <PermanentDeleteButton label={`payment #${payment.id}`} disabled={loading} onClick={onPurge} />}
        </div>
      </td>}
    </tr>
  );
}

export default function PaymentsPanel({ darkMode, canRecycle, canConfirm }) {
  const [request, setRequest] = useState({ filters: initialFilters, page: 1, pageSize: 20, trashed: false });
  const [response, setResponse] = useState(null);
  const [search, setSearch] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [target, setTarget] = useState(null);
  const [notice, setNotice] = useSuccessNotice();
  const dateTrigger = useRef(null);
  const { filters, page, pageSize, trashed } = request;
  const result = response?.request === request ? response : null;
  const analytics = response?.request.filters === filters && response.request.trashed === trashed ? response.report : null;
  const samePage = analytics && response.request.page === page && response.request.pageSize === pageSize;
  const report = result?.report ?? (!result && samePage ? analytics : undefined);
  const loading = !result;
  const error = result?.error;
  const sourceOptions = [...new Set([
    ...(response?.report?.sources?.map(({ provider }) => provider) || []),
    ...(filters.provider ? [filters.provider] : []),
  ])].sort((a, b) => formatProvider(a).localeCompare(formatProvider(b)));
  const currencies = [...new Set([...(response?.report?.currencies || []), ...(filters.currency ? [filters.currency] : [])])];
  const dateRange = formatCalendarRange(filters.dateFrom, filters.dateThrough) || 'All dates';
  const hasFilters = Object.values(filters).some(Boolean);
  const emptyMessage = !trashed && report?.summary?.length
    ? 'Matching transactions are in the Recycle Bin.'
    : hasFilters ? 'No transactions match these filters.' : trashed ? 'The Recycle Bin is empty.' : 'No billing transactions have been recorded.';

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminPayments({ ...request.filters, page: request.page, pageSize: request.pageSize, trashed: request.trashed, signal: controller.signal })
      .then((report) => {
        if (!controller.signal.aborted) setResponse({ request, report });
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setResponse({ request, error: failure.message });
      });
    return () => controller.abort();
  }, [request]);

  function applyFilters(changes) {
    setRequest((current) => ({ ...current, page: 1, filters: { ...current.filters, ...changes } }));
  }

  function reload() {
    setRequest((current) => ({ ...current }));
  }

  return (
    <section aria-labelledby="payments-heading" className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <ApexPanelPageHeading id="payments-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">Payments</ApexPanelPageHeading>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">Track billing transactions, amounts and payment sources.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <RecycleBinToggle active={trashed} className={paymentButton} onClick={() => {
            setRequest((current) => ({ ...current, page: 1, trashed: !current.trashed }));
          }} />
          <button type="button" onClick={reload} disabled={loading} className={paymentButton}>
            <RefreshCw aria-hidden="true" className="size-4" /> Refresh
          </button>
        </div>
      </header>
      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">{notice}</p>}

      <div className={paymentSurface + ' grid grid-cols-2 items-end gap-3 p-3.5 sm:grid-cols-3 sm:p-4 xl:grid-cols-7'}>
        <form className="col-span-2 flex min-w-0 items-end gap-1.5" onSubmit={(event) => {
          event.preventDefault();
          applyFilters({ search: search.trim() });
        }}>
          <label className={fieldLabel + ' min-w-0 flex-1'}>
            <span>Search transactions</span>
            <input type="search" maxLength={190} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Account #, transaction ID, email or reference" className={paymentInput} />
          </label>
          <button type="submit" className={paymentButton + ' size-10 px-0!'} aria-label="Search payments">
            <Search aria-hidden="true" className="size-4" />
          </button>
        </form>
        <label className={fieldLabel + ' min-w-0'}>
          <span>Status</span>
          <select value={filters.status} onChange={(event) => applyFilters({ status: event.target.value })} className={paymentInput}>
            <option value="">All statuses</option>
            {Object.entries(paymentStatuses).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className={fieldLabel + ' min-w-0'}>
          <span>Provider</span>
          <select value={filters.provider} onChange={(event) => applyFilters({ provider: event.target.value })} className={paymentInput}>
            <option value="">All providers</option>
            {sourceOptions.map((provider) => <option key={provider} value={provider}>{formatProvider(provider)}</option>)}
          </select>
        </label>
        <label className={fieldLabel + ' min-w-0'}>
          <span>Currency</span>
          <select value={filters.currency} onChange={(event) => applyFilters({ currency: event.target.value })} className={paymentInput}>
            <option value="">All currencies</option>
            {currencies.map((currency) => <option key={currency} value={currency}>{currency === 'UNKNOWN' ? 'Unspecified' : currency}</option>)}
          </select>
        </label>
        <div className={fieldLabel + ' min-w-0'}>
          <span>Date range (UTC)</span>
          <button
            ref={dateTrigger}
            type="button"
            aria-label={'Filter by date, ' + dateRange}
            aria-haspopup="dialog"
            aria-expanded={calendarOpen}
            onClick={() => setCalendarOpen(true)}
            className={paymentButton + ' w-full justify-start whitespace-nowrap'}
          >
            <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 truncate">{dateRange}</span>
          </button>
        </div>
        <button type="button" disabled={!hasFilters} onClick={() => {
            setSearch('');
            setRequest((current) => ({ ...current, page: 1, filters: initialFilters }));
          }} className={paymentButton + ' min-w-0 whitespace-nowrap'}>Clear filters</button>
      </div>

      {calendarOpen && (
        <AdminDateRangePicker
          triggerRef={dateTrigger}
          title="Payment dates (UTC)"
          dateFrom={filters.dateFrom}
          dateThrough={filters.dateThrough}
          onRangeChange={(dateFrom, dateThrough) => applyFilters({ dateFrom, dateThrough })}
          onDismiss={() => setCalendarOpen(false)}
        />
      )}

      <PaymentAnalytics report={analytics} loading={loading && !analytics} error={error} onRetry={reload}
        darkMode={darkMode} provider={filters.provider} onSelectProvider={(provider) => applyFilters({ provider })} />

      <section aria-labelledby="payment-transactions" className={paymentSurface + ' overflow-hidden'}>
        <h2 id="payment-transactions" className="border-b border-slate-200 px-4 py-3 text-base font-bold dark:border-zinc-800">Transactions</h2>
        <TableViewport label="Payments table" loading={loading && !report}>
          <table className="w-full min-w-[50rem] table-fixed text-left text-sm" aria-busy={loading}>
            <colgroup>
              {['w-[15%]', 'w-[18%]', 'w-[13%]', 'w-[15%]', 'w-[11%]', 'w-[16%]'].map((width, index) => <col key={columns[index]} className={width} />)}
              {canRecycle && <col className="w-[12%]" />}
            </colgroup>
            <thead className="sticky top-0 z-1 bg-slate-50 text-xs font-bold text-slate-600 dark:bg-zinc-900 dark:text-zinc-300">
              <tr>
                {columns.map((label) => <th key={label} scope="col" className="px-3 py-3">{label}</th>)}
                {canRecycle && <th scope="col" className="px-3 py-3">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {loading && !report && <TableRowsSkeleton cellClassName="h-15 px-3"
                cells={[...transactionPlaceholders, ...(canRecycle ? ['ml-auto size-7'] : [])]} />}
              {report?.items.map((payment) => <TransactionRow key={payment.id} payment={payment} trashed={trashed} canRecycle={canRecycle} loading={loading} onOpen={() => setSelected(payment)}
                onRecycle={() => setTarget({ payment, action: trashed ? 'restore' : 'trash' })} onPurge={() => setTarget({ payment, action: 'purge' })} />)}
              {!loading && !report?.items.length && (
                <tr>
                  <td colSpan={columns.length + Number(canRecycle)} className="px-4 py-10 text-center text-slate-600 dark:text-zinc-400">
                    {error ? 'Payment records unavailable.' : emptyMessage}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableViewport>
        <TablePagination
          label="Payment pages"
          itemName="transaction"
          data={report}
          page={report?.page ?? page}
          pageSize={pageSize}
          loading={loading}
          error={error}
          onPageChange={(page) => setRequest((current) => ({ ...current, page }))}
          onPageSizeChange={(pageSize) => setRequest((current) => ({ ...current, page: 1, pageSize }))}
        />
      </section>
      {selected && <PaymentDetailsDialog key={selected.id} transaction={selected} canConfirm={canConfirm} onConfirmed={reload} onClose={() => setSelected(null)} />}
      {canRecycle && target && <RecycleRecordConfirmation action={target.action} label={`Payment #${target.payment.id}`}
        message={actionMessages[target.action].confirmation}
        onClose={() => setTarget(null)} onConfirm={async () => {
          await changePaymentTrash(target.payment.id, target.action);
          reload();
          setNotice(actionMessages[target.action].notice);
        }} />}
    </section>
  );
}
