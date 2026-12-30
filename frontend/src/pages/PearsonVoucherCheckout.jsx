import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, X } from 'lucide-react';
import { checkoutAmounts } from '../../../backend/shared/subscriptionCheckout.js';
import { PEARSON_PRACTICE_DAYS, PEARSON_VOUCHER_PRICE, PEARSON_VOUCHER_PRODUCTS } from '../../../backend/modules/vouchers/voucherTypes.js';
import { subscriptionRequest } from '../../../PTEDashboard/shared/subscription/subscriptionApi.js';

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
    className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/60 sm:p-6">
    <form onSubmit={submit} className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-800"><Ticket aria-hidden="true" className="size-5" /></span>
        <h2 id={heading} className="flex-1 text-lg font-extrabold">{title} exam voucher</h2>
        <button type="button" disabled={saving} onClick={onClose} aria-label="Close checkout" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 disabled:opacity-50"><X aria-hidden="true" className="size-5" /></button>
      </div>
      <dl className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
        <div className="flex justify-between gap-3"><dt>Test country</dt><dd className="font-semibold">Pakistan</dd></div>
        <div className="flex justify-between gap-3"><dt>NinetyPTE practice bonus</dt><dd className="font-semibold">{PEARSON_PRACTICE_DAYS} days</dd></div>
        <div className="flex justify-between gap-3 border-t border-slate-200 pt-2"><dt>Amount to pay</dt><dd className="font-extrabold">PKR {Number(order?.amount ?? amount).toLocaleString('en-PK')}</dd></div>
      </dl>
      {order ? <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950" role="status">
        <p className="font-bold">Order #{order.transactionId} saved</p>
        <p>Share this order number with support to complete payment. We’ll notify you in the Student Portal when your voucher is issued.</p>
        <div className="flex flex-wrap gap-4 font-bold">
          <Link to={planCode === 'pearson-core' ? '/v1/core/contact' : '/v1/contact'} className="underline">Contact support</Link>
          <Link to="/v1/profile/vouchers" className="underline">My Vouchers</Link>
        </div>
      </div> : <>
        <p className="text-sm text-slate-700">Create an order, then contact support to complete payment. Track confirmation and get your issued code in My Vouchers.</p>
        {error && <p role="alert" className="text-sm font-semibold text-rose-700">{error}</p>}
        <button type="submit" disabled={saving} className="min-h-11 w-full cursor-pointer rounded-xl bg-cyan-700 px-4 font-bold text-white hover:bg-cyan-800 disabled:opacity-50">
          {saving ? 'Creating order…' : 'Create payment order'}
        </button>
      </>}
    </form>
  </dialog>;
}
