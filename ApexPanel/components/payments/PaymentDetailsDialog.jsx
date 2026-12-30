import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { Receipt, X } from 'lucide-react';
import { formatAmount, formatPaymentDate, formatProvider, paymentButton, paymentInput, paymentStatuses } from './paymentDisplay';
import { confirmAdminPayment, fetchAdminPayment } from './paymentsApi';

export default function PaymentDetailsDialog({ transaction, canConfirm, onConfirmed, onClose }) {
  const [response, setResponse] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [amountReceived, setAmountReceived] = useState('');
  const [receiptReference, setReceiptReference] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const dialogRef = useRef(null);
  const headingId = useId();
  const { id } = transaction;
  const current = response?.attempt === attempt ? response : null;
  const payment = current?.payment || transaction;
  const eligible = canConfirm && payment.status === 'pending' && payment.provider === 'local' && !payment.trashedAt;

  async function submitConfirmation(event) {
    event.preventDefault();
    if (saving || !eligible) return;
    setSaving(true);
    setConfirmation(null);
    try {
      const result = await confirmAdminPayment(id, { receiptReference, amountReceived });
      setConfirmation({ result });
      setVerifying(false);
      setAttempt((value) => value + 1);
      onConfirmed();
    } catch (error) {
      setConfirmation({ error: error.message });
    } finally {
      setSaving(false);
    }
  }

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminPayment(id, { signal: controller.signal })
      .then((payment) => {
        if (!controller.signal.aborted) setResponse({ attempt, payment });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResponse({ attempt, error: error.message });
      });
    return () => controller.abort();
  }, [id, attempt]);

  const status = paymentStatuses[payment.status];
  const customer = payment.customer;
  const records = [
    ['Customer', customer?.name],
    ['Account number', formatAccountNumber(payment.customer?.accountNumber) || '—'],
    ['Email', customer?.email],
    ['Plan', payment.planName],
    ['Plan code', payment.planCode],
    ['Recorded at (UTC)', formatPaymentDate(payment.createdAt)],
    ['Recorded provider', formatProvider(payment.provider)],
    ['Provider reference', payment.providerReference],
    ...(!current || current.payment ? [
      ['Recorded payment method', payment.paymentMethod],
      ['Channel', payment.channel],
      ...(payment.discountCode ? [
        payment.discountOfferId ? ['Built-in offer', `#${payment.discountOfferId}`] : ['Discount code', payment.discountCode],
        ['Amount saved', formatAmount(payment.discountSaved, payment.currency)],
      ] : []),
    ] : []),
  ];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}
      onClick={(event) => { if (!saving && event.target === event.currentTarget) onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-lg overflow-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-800 dark:bg-[#14171c] dark:text-zinc-100"
    >
      <div className="space-y-4 p-4 sm:p-6">
        <header className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-400/10 dark:text-cyan-300">
            <Receipt aria-hidden="true" className="size-5" />
          </span>
          <h2 id={headingId} className="flex-1 text-lg font-bold">Payment #{id}</h2>
          <button type="button" aria-label="Close payment detail" onClick={onClose} disabled={saving} className={paymentButton + ' size-11 px-0!'}>
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xl font-bold tabular-nums">{formatAmount(payment.amount, payment.currency)}</p>
          <span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' + (status?.style || '')}>{status?.label || payment.status}</span>
        </div>
        <dl aria-busy={!current} className="grid grid-cols-2 gap-x-3 gap-y-4 rounded-xl border border-slate-200 p-4 dark:border-zinc-800">
          {records.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs font-medium text-slate-600 dark:text-zinc-400">{label}</dt>
              <dd className="mt-0.5 flex min-h-5 items-center text-sm font-semibold [overflow-wrap:anywhere]">
                {!current && !value ? <Shimmer className="h-3 w-24 max-w-full" /> : value || 'Not recorded'}
              </dd>
            </div>
          ))}
        </dl>
        {current?.error && (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{current.error}</p>
            <button type="button" onClick={() => setAttempt((value) => value + 1)} className={paymentButton}>Retry</button>
          </div>
        )}
        {confirmation?.result && <p role="status" className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          Payment confirmed.{confirmation.result.rewardDays > 0 && ` ${confirmation.result.rewardDays} Premium days credited to the referrer.`}
          {confirmation.result.voucherOrderId && ` Pearson voucher request #${confirmation.result.voucherOrderId} is ready to issue.`}
          {confirmation.result.mockVoucherCount > 0 && ` ${confirmation.result.mockVoucherCount} mock ${confirmation.result.mockVoucherCount === 1 ? 'voucher' : 'vouchers'} allocated.`}
        </p>}
        {eligible && !confirmation?.result && (verifying ? <form onSubmit={submitConfirmation}
          className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-zinc-800">
          <h3 className="font-bold">Confirm received payment</h3>
          <p className="text-sm text-slate-600 dark:text-zinc-400">Match the receipt and amount against the payment received before confirming this order.</p>
          {Number(payment.amount) > 0 && <label className="block text-sm font-semibold">Receipt reference
            <input className={`${paymentInput} mt-1`} value={receiptReference} required minLength={3} maxLength={120} disabled={saving}
              onChange={(event) => setReceiptReference(event.target.value)} /></label>}
          <label className="block text-sm font-semibold">Amount received ({payment.currency})
            <input className={`${paymentInput} mt-1`} type="number" inputMode="decimal" min="0" step="0.01" max="99999999.99" required
              value={amountReceived} disabled={saving} onChange={(event) => setAmountReceived(event.target.value)} /></label>
          {confirmation?.error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{confirmation.error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={paymentButton} disabled={saving} onClick={() => { setVerifying(false); setConfirmation(null); }}>Cancel</button>
            <button type="submit" disabled={saving} className="min-h-11 rounded-lg bg-theme-primary px-4 text-sm font-semibold text-theme-on-primary disabled:opacity-50">
              {saving ? 'Confirming…' : 'Confirm payment'}
            </button>
          </div>
        </form> : <button type="button" className={paymentButton} onClick={() => setVerifying(true)}>Verify payment</button>)}
      </div>
    </dialog>
  );
}
