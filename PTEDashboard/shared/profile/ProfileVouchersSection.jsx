import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, ChevronLeft, ChevronRight, ClipboardList, Copy, GraduationCap, Ticket } from 'lucide-react';
import { checkoutProductName } from '../../../backend/shared/checkoutProducts.js';
import { LoadingNumber, Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import VoucherStatus from '../../../frontend/src/components/common/VoucherStatus';
import { usePortal } from '../portalContext';
import useStudentLiveData from '../analytics/useStudentLiveData';
import { subscriptionRequest } from '../subscription/subscriptionApi';

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const expiryDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
const actionClass = 'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-45';
const borderButton = 'border border-slate-200 text-[#0b4a7b] hover:bg-sky-50 dark:border-zinc-700 dark:text-sky-200 dark:hover:bg-white/10';
const listGrid = 'grid gap-3 @3xl:grid-cols-2';
const recordClass = 'min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900';
const tabs = [
  { type: 'pearson', label: 'Pearson exam', Icon: GraduationCap },
  { type: 'mock', label: 'Mock preparation', Icon: ClipboardList },
];

function StudentCode({ code }) {
  const [copyState, setCopyState] = useState('');
  const Icon = copyState === 'Copied' ? Check : Copy;
  async function copyCode() {
    try { await navigator.clipboard.writeText(code); setCopyState('Copied'); }
    catch { setCopyState('Select and copy the code.'); }
  }
  return <div className="mt-auto border-t border-dashed border-slate-200 bg-sky-50/65 p-4 dark:border-zinc-700 dark:bg-sky-400/5">
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[#0b4a7b] dark:text-sky-200">Voucher code</p>
        <code className="mt-0.5 block text-sm leading-snug font-bold wrap-anywhere select-all">{code}</code>
      </div>
      <button type="button" aria-label="Copy voucher code" className={`${actionClass} ${borderButton} bg-white dark:bg-zinc-900`} onClick={copyCode}>
        <Icon aria-hidden="true" className="size-4" />{copyState === 'Copied' ? 'Copied' : 'Copy'}
      </button>
    </div>
    <p role="status" className={copyState && copyState !== 'Copied' ? 'mt-2 text-xs font-medium text-slate-700 dark:text-zinc-300' : 'sr-only'}>{copyState}</p>
  </div>;
}

function VoucherItem({ item, pearson }) {
  const code = pearson ? item.voucher_code : item.code;
  const title = pearson ? item.exam_type : checkoutProductName(item.planCode);
  const dateAdded = pearson ? item.created_at : item.allocatedAt;
  const Icon = pearson ? GraduationCap : ClipboardList;
  const entries = [
    [pearson ? 'Requested' : 'Allocated', date.format(new Date(dateAdded))],
    ...(item.paymentId ? [['Payment order', `#${item.paymentId}`]] : []),
    ...(item.country_code ? [['Test country', item.country_code === 'PK' ? 'Pakistan' : item.country_code]] : []),
    ...(item.expires_on ? [['Expires', expiryDate.format(new Date(item.expires_on))]] : []),
    ...(item.blueprintCode ? [['Mock test ID', item.blueprintCode]] : []),
  ];
  return <li className={`${recordClass} flex flex-col`}>
    <div className="flex flex-1 flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-[#0b4a7b] dark:bg-sky-400/10 dark:text-sky-200"><Icon aria-hidden="true" className="size-5" /></span>
        <div className="min-w-30 flex-1">
          <h3 className="text-sm font-extrabold wrap-anywhere sm:text-base">{title}</h3>
          <p className="text-xs text-slate-600 dark:text-zinc-400">{pearson ? 'Request' : 'Voucher'} <span className="font-mono">#{item.id}</span></p>
        </div>
        <VoucherStatus status={item.status} />
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
        {entries.map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-slate-600 dark:text-zinc-400">{label}</dt><dd className="mt-0.5 font-semibold wrap-anywhere">{value}</dd>
        </div>)}
      </dl>
      {pearson && item.status === 'pending' && <p className="mt-auto rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">Payment confirmed. We’ll notify you when your code is ready.</p>}
      {pearson && item.status === 'issued' && <p className="text-xs leading-relaxed text-slate-700 dark:text-zinc-300">Enter this code at Pearson checkout for your selected exam and country.</p>}
    </div>
    {code && <StudentCode key={code} code={code} />}
  </li>;
}

function VoucherList({ type }) {
  const [page, setPage] = useState(1);
  const load = useCallback((signal) => subscriptionRequest(`/api/billing/my-vouchers/${type}?page=${page}`, undefined, signal), [type, page]);
  const { data, pending, error, refresh } = useStudentLiveData(load);
  const { portalMode } = usePortal();
  const pearson = type === 'pearson';
  const base = portalMode === 'core' ? '/v1/core' : '/v1';
  const total = data?.total;
  return <div className="space-y-3.5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1 basis-52">
        <h2 className="text-base font-extrabold tracking-tight sm:text-lg">{pearson ? 'Pearson requests' : 'Mock test vouchers'}</h2>
        <p className="mt-1 max-w-120 text-sm text-slate-700 dark:text-zinc-300">{pearson ? 'Track your request and find your exam booking code.'
          : 'One voucher unlocks a Full, Sectional, Timed Sectional, or Create Your Own mock. Resume or retake that mock using the same allocation.'}</p>
      </div>
      <Link to={pearson ? '/book-exam' : `${base}/mock-test/mock-test-list`} className={`${actionClass} bg-[#0b4a7b] text-white hover:bg-[#08375c]`}>
        {pearson ? 'Get Pearson voucher' : 'Open mock tests'}<ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </header>
    <p role="status" className="min-h-5 text-xs font-semibold text-slate-600 dark:text-zinc-400">
      <LoadingNumber loading={pending} value={total == null ? null : `${total} ${pearson ? (total === 1 ? 'request' : 'requests') : (total === 1 ? 'voucher' : 'vouchers')}`} fallback="" className="w-20" />
    </p>
    <div aria-busy={pending}>
      {pending && <div className={listGrid}>{[1, 2].map((row) => <div key={row} className={`${recordClass} space-y-3 p-4`}>
        <Shimmer className="h-5 w-36" /><Shimmer className="h-3 w-24" /><Shimmer variant="block" className="mt-3 h-12 w-full rounded-xl" />
      </div>)}</div>}
      {error && <p role="alert" className="mb-3 rounded-xl border border-rose-100 bg-rose-50 px-3 text-sm font-semibold text-rose-800 dark:border-rose-500/25 dark:bg-rose-400/10 dark:text-rose-200">
        {error.message}{' '}<button type="button" onClick={refresh} className="min-h-11 cursor-pointer px-1 font-bold underline">Retry</button>
      </p>}
      {data?.items.length ? <ul className={listGrid}>{data.items.map((item) => <VoucherItem key={item.id} item={item} pearson={pearson} />)}</ul>
        : data && <div className={`${recordClass} flex min-h-40 flex-col items-center justify-center gap-2 px-4 py-6 text-center`}>
          <span className="grid size-11 place-items-center rounded-2xl bg-sky-50 text-[#0b4a7b] dark:bg-sky-400/10 dark:text-sky-200"><Ticket aria-hidden="true" className="size-5" /></span>
          <p className="text-sm font-semibold text-slate-700 dark:text-zinc-300">No {pearson ? 'Pearson voucher requests' : 'mock test vouchers'} yet.</p>
        </div>}
    </div>
    {data?.totalPages > 1 && <nav aria-label="Voucher pages" className="flex items-center justify-between gap-2 text-sm">
      <button type="button" className={`${actionClass} ${borderButton} bg-white dark:bg-zinc-900`} aria-label="Previous page" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}><ChevronLeft aria-hidden="true" className="size-4" /></button>
      <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400">Page {data.page} of {data.totalPages}</span>
      <button type="button" className={`${actionClass} ${borderButton} bg-white dark:bg-zinc-900`} aria-label="Next page" disabled={data.page >= data.totalPages} onClick={() => setPage(data.page + 1)}><ChevronRight aria-hidden="true" className="size-4" /></button>
    </nav>}
  </div>;
}

export default function ProfileVouchersSection() {
  const [params, setParams] = useSearchParams();
  const type = params.get('type') === 'mock' ? 'mock' : 'pearson';
  return <section className="@container min-w-0 space-y-4 text-slate-900 dark:text-zinc-100" aria-label="My Vouchers">
    <nav aria-label="My voucher types" className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-zinc-800 dark:bg-zinc-900">
      {tabs.map(({ type: value, label, Icon }) => <button key={value} type="button" aria-pressed={type === value}
        className={`${actionClass} min-w-0 px-1.5 text-xs sm:text-sm ${type === value
          ? 'bg-sky-50 text-[#0b4a7b] ring-1 ring-sky-200 dark:bg-sky-400/10 dark:text-sky-200 dark:ring-sky-400/25'
          : 'text-slate-600 hover:bg-slate-50 dark:text-zinc-400 dark:hover:bg-white/10'}`}
        onClick={() => setParams((current) => { const next = new URLSearchParams(current); next.set('type', value); return next; }, { replace: true })}>
        <Icon aria-hidden="true" className="size-4 shrink-0" />{label}
      </button>)}
    </nav>
    <VoucherList key={type} type={type} />
  </section>;
}
