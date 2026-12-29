import PortalDialog from '../PortalDialog';

export function formatReceiptAmount({ amount, currency }) {
  const value = Number(amount).toFixed(2);
  return currency ? `${currency} ${value}` : value;
}

export function formatReceiptDate(value) {
  const date = value && new Date(value);
  return date && Number.isFinite(date.getTime()) ? date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}

export default function PaymentReceiptModal({ receipt, onClose }) {
  if (!receipt) return null;
  const fields = [['Plan', receipt.planName], ['Amount', formatReceiptAmount(receipt)], ['Status', receipt.status],
    ['Order date', formatReceiptDate(receipt.orderedAt)], ['Confirmed on', formatReceiptDate(receipt.paidAt)],
    ['Receipt reference', receipt.receiptReference ?? '—']];
  return <PortalDialog title={`Payment order #${receipt.id}`} onClose={onClose}>
    <dl className="grid grid-cols-2 gap-4 p-5">
      {fields.map(([label, value]) => <div className="min-w-0" key={label}>
        <dt className="text-xs font-medium text-slate-600 dark:text-zinc-400">{label}</dt>
        <dd className="mt-1 text-sm font-semibold wrap-anywhere">{value}</dd>
      </div>)}
    </dl>
  </PortalDialog>;
}
