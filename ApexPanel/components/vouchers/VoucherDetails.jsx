import { useId, useState } from 'react';
import { Archive, Check, ClipboardList, Copy, GraduationCap, ReceiptText, Ticket, UserRound, X } from 'lucide-react';
import { formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { checkoutProductName } from '../../../backend/shared/checkoutProducts.js';
import VoucherStatus from '../../../frontend/src/components/common/VoucherStatus';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { formatRecordDate, recordDrawerClass, recordIconButton, recordNumber, recordPrimaryButton } from '../commerce/recordDisplay';
import useRecordDrawer from '../commerce/useRecordDrawer';
import { revokeMockVoucher } from './voucherApi';

const dayInPakistan = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', dateStyle: 'short' });

export function stockStatus(row) {
  if (row.order_id) return 'issued';
  return row.expires_on && row.expires_on < dayInPakistan.format(new Date()) ? 'expired' : 'available';
}

export const pearsonOrderEditable = (row) => ['pending', 'issued'].includes(row.status);

function CodeBlock({ code }) {
  const [copyState, setCopyState] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(code); setCopyState('Copied'); }
    catch { setCopyState('Select and copy the code.'); }
  }
  return <div className="rounded-2xl border border-theme-primary/25 bg-theme-accent-soft p-4 dark:bg-theme-primary/10">
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <h3 className="text-xs font-bold text-theme-secondary dark:text-theme-dark-accent">Voucher code</h3>
        <code className="mt-1 block font-mono text-sm font-bold wrap-anywhere select-all text-slate-950 dark:text-white">{code}</code>
      </div>
      <button type="button" onClick={copy} aria-label="Copy voucher code" title="Copy voucher code" className={`${recordIconButton} bg-white dark:bg-white/10`}>
        {copyState === 'Copied' ? <Check aria-hidden="true" className="size-4 text-emerald-700 dark:text-emerald-300" /> : <Copy aria-hidden="true" className="size-4" />}
      </button>
    </div>
    <p role="status" className={copyState ? 'mt-2 text-xs font-semibold text-theme-secondary dark:text-theme-dark-accent' : 'sr-only'}>{copyState}</p>
  </div>;
}

function DetailGroup({ title, icon: Icon, entries }) {
  return <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-zinc-800">
    <h3 className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-3 text-sm font-bold dark:border-zinc-800 dark:bg-white/[0.03]">
      <Icon aria-hidden="true" className="size-4 shrink-0 text-slate-600 dark:text-zinc-400" />{title}
    </h3>
    <dl className="grid grid-cols-2 gap-x-4 gap-y-4 px-4 py-4">
      {entries.map(([label, value]) => <div key={label} className={`min-w-0 ${label === 'Email' || label === 'Staff note' ? 'col-span-full' : ''}`}>
        <dt className="text-xs font-medium text-slate-600 dark:text-zinc-400">{label}</dt>
        <dd className="mt-0.5 text-sm font-semibold wrap-anywhere whitespace-pre-wrap">{value ?? '—'}</dd>
      </div>)}
    </dl>
  </section>;
}

function VoucherDetail({ title, reference, icon: Icon, status, code, groups, onClose, renderActions }) {
  const { dialogRef, close } = useRecordDrawer(onClose);
  const heading = useId();
  const actions = renderActions?.(close);

  return <dialog ref={dialogRef} aria-labelledby={heading} onCancel={(event) => { event.preventDefault(); close(); }} className={recordDrawerClass}>
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-start gap-3 border-b border-slate-200 px-4 pt-5 pb-4 sm:px-6 dark:border-zinc-800">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-theme-accent-soft text-theme-secondary dark:bg-white/10 dark:text-theme-dark-accent">
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={heading} className="text-lg font-extrabold tracking-tight sm:text-xl">{title}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5"><span className="font-mono text-xs text-slate-600 dark:text-zinc-400">#{reference}</span><VoucherStatus status={status} /></div>
        </div>
        <button type="button" aria-label="Close details" onClick={() => close()} className={recordIconButton}><X aria-hidden="true" className="size-5" /></button>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
        {code && <CodeBlock code={code} />}
        {groups.map(({ title: label, icon, entries }) => <DetailGroup key={label} title={label} icon={icon} entries={entries} />)}
      </div>
      {actions && <footer className="flex shrink-0 justify-end border-t border-slate-200 px-4 py-3 sm:px-6 dark:border-zinc-800">{actions}</footer>}
    </div>
  </dialog>;
}

function studentGroup(customer, userId) {
  return { title: 'Student', icon: UserRound, entries: [
    ['Name', customer?.name], ['User ID', `#${userId}`], ['Account number', formatAccountNumber(customer?.accountNumber) || null],
    ['Phone', customer?.phone || null], ['Email', customer?.email], ['Account status', customer ? customer.deleted ? 'Deleted' : 'Active' : null],
  ] };
}

function paymentGroup(row) {
  const amount = row.amount == null ? null : `${row.currency} ${recordNumber.format(row.amount)}`;
  return { title: 'Payment', icon: ReceiptText, entries: [
    ['Allocation source', row.paymentId ? `Payment #${row.paymentId}` : 'Manual'], ['Payment status', row.paymentArchivedAt ? 'Archived' : row.paymentStatus],
    ['Amount paid', row.paymentStatus === 'paid' ? amount : null], ['Payment confirmed', row.paidAt && formatRecordDate(row.paidAt)], ['Receipt reference', row.receiptReference],
  ] };
}

export function PearsonDetails({ record, canManage, onClose, onEdit }) {
  const groups = [
    { title: 'Exam booking', icon: GraduationCap, entries: [['Exam', record.exam_type], ['Country', record.country_code], ['Plan code', record.planCode],
      ['Exam savings', `PKR ${recordNumber.format(record.discount_pkr)}`], ['Requested', formatRecordDate(record.created_at)],
      ['Issued', record.issued_at && formatRecordDate(record.issued_at)], ['Issued by', record.actor?.name ?? record.issuedBy], ['Expires', record.expires_on],
      ...(record.staff_note ? [['Staff note', record.staff_note]] : [])] },
    studentGroup(record.customer, record.user_id), paymentGroup(record),
  ];
  return <VoucherDetail title="Pearson order" reference={record.id} icon={GraduationCap} status={record.status} code={record.voucher_code} groups={groups} onClose={onClose}
    renderActions={(close) => canManage && pearsonOrderEditable(record) && <button type="button" className={recordPrimaryButton} onClick={() => close(onEdit)}>Manage voucher</button>} />;
}

export function InventoryDetails({ record, onClose }) {
  const groups = [{ title: 'Supplier inventory', icon: Archive, entries: [['Exam', record.exam_type], ['Country', record.country_code], ['Expires', record.expires_on],
    ['Supplier reference', record.supplier_reference], ['Allocated order', record.order_id ? `#${record.order_id}` : null],
    ['Added', formatRecordDate(record.created_at)], ['Added by', record.actor?.name ?? record.created_by]] }];
  return <VoucherDetail title="Supplier code" reference={record.id} icon={Archive} status={stockStatus(record)} code={record.code} groups={groups} onClose={onClose} />;
}

export function MockDetails({ record, canManage, onClose, onChange }) {
  const [confirmation, setConfirmation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const groups = [
    { title: 'Allocation', icon: Ticket, entries: [['Package', checkoutProductName(record.planCode)], ['Pack item', record.slot], ['Plan code', record.planCode],
      ['Allocated by', record.actor?.name ?? record.allocatedBy], ['Allocated', formatRecordDate(record.allocatedAt)],
      ['Redeemed', record.redeemedAt && formatRecordDate(record.redeemedAt)], ['Mock test ID', record.blueprintCode],
      ['Revoked', record.revokedAt && formatRecordDate(record.revokedAt)], ...(record.staffNote ? [['Staff note', record.staffNote]] : [])] },
    studentGroup(record.customer, record.userId), paymentGroup(record),
  ];
  async function revoke() {
    setBusy(true);
    try {
      await revokeMockVoucher(record.id);
      setConfirmation(null);
      confirmation.finish();
    }
    catch (failure) { setError(failure.message); setBusy(false); }
  }
  return <>
    <VoucherDetail title="Mock test voucher" reference={record.id} icon={ClipboardList} status={record.status} code={record.code} groups={groups} onClose={onClose}
      renderActions={(close) => canManage && record.status === 'available' && <button type="button" className="min-h-11 cursor-pointer rounded-xl border border-rose-500/30 px-4 text-sm font-bold text-rose-700 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-rose-500 dark:text-rose-300 dark:hover:bg-rose-500/10"
        onClick={() => { setError(''); setConfirmation({ finish: () => close(onChange) }); }}>Revoke voucher</button>} />
    {confirmation && <ConfirmDeleteModal open native busy={busy} error={error} title="Revoke this mock voucher?"
      itemLabel={`Voucher #${record.id}`} message="The student will lose this unused mock test voucher."
      confirmLabel="Revoke voucher" busyLabel="Revoking…" onCancel={() => setConfirmation(null)} onConfirm={revoke} />}
  </>;
}
