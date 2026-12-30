import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Ticket } from 'lucide-react';
import { checkoutProductName } from '../../../backend/shared/checkoutProducts.js';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { usePortal } from '../portalContext';
import useStudentLiveData from '../analytics/useStudentLiveData';
import { subscriptionRequest } from '../subscription/subscriptionApi';

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const tabClass = 'min-h-11 cursor-pointer rounded-xl px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-cyan-600';
const linkClass = 'inline-flex min-h-10 items-center text-sm font-bold text-[#0b4a7b] underline underline-offset-2';

function VoucherItem({ item, pearson }) {
  const [copyState, setCopyState] = useState('');
  const code = pearson ? item.voucher_code : item.code;
  const title = pearson ? item.exam_type : checkoutProductName(item.planCode);
  const dateAdded = pearson ? item.created_at : item.allocatedAt;
  async function copyCode() {
    try { await navigator.clipboard.writeText(code); setCopyState('Copied'); }
    catch { setCopyState('Select and copy the code'); }
  }
  return <li className="space-y-3 rounded-xl border border-slate-200 p-4">
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Ticket aria-hidden="true" className="size-4 text-cyan-700" />
      <h3 className="flex-1 font-extrabold text-slate-900">{title}</h3>
      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold capitalize text-slate-700">{item.status}</span>
    </div>
    <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
      <div><dt className="text-slate-600">{pearson ? 'Request' : 'Voucher ID'}</dt><dd className="font-bold">#{item.id}</dd></div>
      <div><dt className="text-slate-600">{pearson ? 'Requested' : 'Allocated'}</dt><dd className="font-bold">{date.format(new Date(dateAdded))}</dd></div>
      {item.paymentId && <div><dt className="text-slate-600">Payment order</dt><dd className="font-bold">#{item.paymentId}</dd></div>}
      {item.country_code && <div><dt className="text-slate-600">Test country</dt><dd className="font-bold">{item.country_code === 'PK' ? 'Pakistan' : item.country_code}</dd></div>}
      {item.expires_on && <div><dt className="text-slate-600">Expires</dt><dd className="font-bold">{item.expires_on}</dd></div>}
      {item.blueprintCode && <div><dt className="text-slate-600">Mock test ID</dt><dd className="font-bold break-all">{item.blueprintCode}</dd></div>}
    </dl>
    {code && <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5">
      <code className="min-w-0 flex-1 select-all wrap-anywhere text-xs font-bold sm:text-sm">{code}</code>
      <button type="button" className={`${linkClass} cursor-pointer`} onClick={copyCode}>Copy code</button>
      <span role="status" className="text-xs font-medium text-emerald-800">{copyState}</span>
    </div>}
    {pearson && item.status === 'pending' && <p className="text-xs text-slate-700">Payment confirmed. Your Pearson code is awaiting issue.</p>}
    {pearson && item.status === 'issued' && <p className="text-xs text-slate-700">Enter this code at Pearson checkout for your selected exam and test country.</p>}
  </li>;
}

function VoucherList({ type }) {
  const [page, setPage] = useState(1);
  const load = useCallback((signal) => subscriptionRequest(`/api/billing/my-vouchers/${type}?page=${page}`, undefined, signal), [type, page]);
  const { data, pending, error, refresh } = useStudentLiveData(load);
  const { portalMode } = usePortal();
  const pearson = type === 'pearson';
  const base = portalMode === 'core' ? '/v1/core' : '/v1';
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-slate-700">{pearson ? 'Track confirmed requests and find your exam booking code.'
        : 'Starting a new eligible mock uses one available voucher from your account. Retaking that same mock uses the existing allocation.'}</p>
      <Link to={pearson ? '/book-exam' : `${base}/mock-test/mock-test-list`} className={linkClass}>{pearson ? 'Get Pearson voucher' : 'Open mock tests'}</Link>
    </div>
    {pending && <div aria-label="Loading vouchers" className="space-y-3"><Shimmer className="h-28 rounded-xl" /><Shimmer className="h-28 rounded-xl" /></div>}
    {error && <p role="alert" className="text-sm text-rose-700">{error.message}{' '}<button type="button" onClick={refresh} className="cursor-pointer font-bold underline">Retry</button></p>}
    {data?.items.length ? <ul className="space-y-3">{data.items.map((item) => <VoucherItem key={item.id} item={item} pearson={pearson} />)}</ul>
      : data && <p className="rounded-xl border border-slate-200 p-4 text-sm text-slate-600">No {pearson ? 'Pearson voucher requests' : 'mock test vouchers'} yet.</p>}
    {data?.totalPages > 1 && <nav aria-label="Voucher pages" className="flex items-center justify-between gap-2 text-sm">
      <button type="button" className={tabClass} disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>Previous</button>
      <span>Page {data.page} of {data.totalPages}</span>
      <button type="button" className={tabClass} disabled={data.page >= data.totalPages} onClick={() => setPage(data.page + 1)}>Next</button>
    </nav>}
  </div>;
}

export default function ProfileVouchersSection() {
  const [params, setParams] = useSearchParams();
  const type = params.get('type') === 'mock' ? 'mock' : 'pearson';
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
    <nav aria-label="My voucher types" className="flex flex-wrap gap-2">
      {['pearson', 'mock'].map((value) => <button key={value} type="button" aria-pressed={type === value}
        className={`${tabClass} ${type === value ? 'bg-[#0b4a7b] text-white' : 'bg-slate-50 text-[#0b4a7b]'}`}
        onClick={() => setParams({ type: value }, { replace: true })}>{value === 'pearson' ? 'Pearson exam' : 'Mock preparation'}</button>)}
    </nav>
    <VoucherList key={type} type={type} />
  </section>;
}
