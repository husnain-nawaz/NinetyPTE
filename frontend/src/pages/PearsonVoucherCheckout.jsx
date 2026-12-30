import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Gift, MapPin, Ticket, X } from 'lucide-react';
import { checkoutAmounts } from '../../../backend/shared/subscriptionCheckout.js';
import { PEARSON_PRACTICE_DAYS, PEARSON_VOUCHER_PRICE, PEARSON_VOUCHER_PRODUCTS } from '../../../backend/modules/vouchers/voucherTypes.js';
import { subscriptionRequest } from '../../../PTEDashboard/shared/subscription/subscriptionApi.js';

const primaryButton = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#086d7e] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#075666] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 disabled:cursor-default disabled:opacity-60';

export default function PearsonVoucherCheckout({ planCode, onClose }) {
  const [order, setOrder] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const checkoutKey = useRef(null);
  const dialog = useRef(null);
  const heading = useId();
  const { amount } = checkoutAmounts(PEARSON_VOUCHER_PRICE);
  const title = PEARSON_VOUCHER_PRODUCTS[planCode];

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (saving || order) return;
    checkoutKey.current ??= crypto.randomUUID();
    setSaving(true);
    setError('');
    try {
      setOrder(await subscriptionRequest('/api/billing/orders', { planCode, checkoutKey: checkoutKey.current, quotedAmount: amount }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby={heading}
    onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}
    className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/55 backdrop:backdrop-blur-[2px]">
    <form onSubmit={submit}>
      <header className="flex items-start gap-3 bg-[#0b304c] px-4 py-5 text-white sm:px-6 sm:py-6">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10 text-cyan-200"><Ticket aria-hidden="true" className="size-5" /></span>
        <h2 id={heading} className="min-w-0 flex-1 self-center text-lg font-extrabold tracking-tight sm:text-xl">{title} exam voucher</h2>
        <button type="button" disabled={saving} onClick={onClose} aria-label="Close checkout" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-white/85 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-50"><X aria-hidden="true" className="size-5" /></button>
      </header>
      <div className="space-y-4 p-4 sm:p-6">
        <dl className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 text-sm">
          <div className="flex items-center justify-between gap-3 px-4 py-3"><dt className="flex items-center gap-2 text-slate-600"><MapPin aria-hidden="true" className="size-4 shrink-0" />Test country</dt><dd className="font-semibold">Pakistan</dd></div>
          <div className="flex items-center justify-between gap-3 px-4 py-3"><dt className="flex items-center gap-2 text-slate-600"><Gift aria-hidden="true" className="size-4 shrink-0" />NinetyPTE practice bonus</dt><dd className="shrink-0 font-semibold">{PEARSON_PRACTICE_DAYS} days</dd></div>
          <div className="flex items-center justify-between gap-3 bg-sky-50 px-4 py-3"><dt className="font-semibold text-[#0b4a7b]">Amount to pay</dt><dd className="text-lg font-extrabold tracking-tight text-[#0b4a7b]">PKR {Number(order?.amount ?? amount).toLocaleString('en-PK')}</dd></div>
        </dl>
        {order ? <div className="space-y-3" role="status">
          <div className="flex gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-emerald-700" />
            <div><p className="font-bold">Order #{order.transactionId} saved</p><p className="mt-1 leading-relaxed">Share the order number with support to complete payment. We’ll notify you in the Student Portal when your voucher is issued.</p></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={planCode === 'pearson-core' ? '/v1/core/contact' : '/v1/contact'} className={primaryButton}>Contact support <ArrowRight aria-hidden="true" className="size-4" /></Link>
            <Link to="/v1/profile/vouchers" className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-4 text-sm font-bold text-[#0b4a7b] hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-cyan-700">My Vouchers</Link>
          </div>
        </div> : <>
          <p className="text-sm leading-relaxed text-slate-700">Create an order and contact support to complete payment. Your issued code will appear in My Vouchers.</p>
          {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-800">{error}</p>}
          <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
            {saving ? 'Creating order…' : 'Create payment order'}<ArrowRight aria-hidden="true" className="size-4" />
          </button>
        </>}
      </div>
    </form>
  </dialog>;
}
