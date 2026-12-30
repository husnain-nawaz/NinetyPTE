import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Archive, ClipboardList, GraduationCap, Ticket, X } from 'lucide-react';
import { formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { checkoutProductName } from '../../../backend/shared/checkoutProducts.js';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import CommerceRecordsPanel from '../commerce/CommerceRecordsPanel';
import { formatRecordDate, recordNumber } from '../commerce/recordDisplay';
import { changeVoucherTrash, fetchExamVoucherOrders, fetchMockVouchers, fetchPearsonStock, grantMockVouchers,
  revokeMockVoucher, saveExamVoucherOrder, savePearsonStock } from './voucherApi';
import VoucherEditor, { MockGrantEditor, PearsonStockEditor } from './VoucherEditor';

const actionClass = 'inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-theme-primary';
const primary = `${actionClass} bg-theme-primary text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover`;
const tones = {
  pending: 'bg-amber-500/10 text-amber-800 dark:text-amber-200',
  available: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
  issued: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
  used: 'bg-sky-500/10 text-sky-800 dark:text-sky-200',
};
const statusBadge = (status) => <span className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${tones[status] ?? 'bg-slate-500/10 text-slate-700 dark:text-zinc-300'}`}>{status}</span>;
const paymentSource = (id) => id ? `Payment #${id}` : 'Manual';
const amount = (row) => row.amount == null ? null : `${row.currency} ${recordNumber.format(row.amount)}`;
const account = (row) => row.customer
  ? <><span className="block font-semibold">{row.customer.name}</span><span className="text-xs text-slate-600 dark:text-zinc-400">{formatAccountNumber(row.customer.accountNumber)}</span></>
  : `User #${row.user_id ?? row.userId}`;
const stockStatus = (row) => row.order_id ? 'issued' : row.expires_on && row.expires_on < new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', dateStyle: 'short' }).format(new Date()) ? 'expired' : 'available';

const pearsonOrders = {
  id: 'vouchers', title: 'Pearson voucher orders', description: 'Review paid requests and issue the supplier code for the official exam.', Icon: GraduationCap,
  itemName: 'voucher order', addLabel: 'Issue voucher manually', editLabel: (row) => `Manage Pearson order ${row.id}`,
  canEdit: (row) => ['pending', 'issued'].includes(row.status), savedMessage: 'Pearson voucher order saved.', empty: 'No Pearson voucher orders found.',
  searchPlaceholder: 'Voucher code, account number, or #ID', statuses: ['pending', 'issued', 'used', 'cancelled'],
  read: fetchExamVoucherOrders, save: saveExamVoucherOrder, changeTrash: changeVoucherTrash, recordLabel: (row) => `Pearson order #${row.id}`,
  trashMessage: 'The order will move to the Recycle Bin and its code will be hidden from My Vouchers.',
  restoreMessage: 'The student will regain access to this order from My Vouchers.',
  purgeMessage: 'The order will be removed. Any assigned inventory code stays reserved.',
  columns: [
    ['Order', (row) => `#${row.id}`], ['Student', account], ['Exam', (row) => row.exam_type],
    ['Source', (row) => paymentSource(row.paymentId)], ['Status', (row) => statusBadge(row.status)],
    ['Requested', (row) => formatRecordDate(row.created_at)],
  ],
};

const pearsonStock = {
  id: 'pearson-inventory', title: 'Pearson inventory', description: 'Record supplier codes for future exam voucher requests.', Icon: Archive,
  itemName: 'inventory voucher', addLabel: 'Add supplier code', canEdit: () => false, savedMessage: 'Pearson voucher added to inventory.',
  empty: 'No supplier codes found.', searchPlaceholder: 'Voucher code, supplier reference, or #ID',
  read: fetchPearsonStock, save: savePearsonStock, recordLabel: (row) => `inventory voucher #${row.id}`,
  columns: [
    ['Inventory ID', (row) => `#${row.id}`], ['Exam', (row) => row.exam_type], ['Country', (row) => row.country_code],
    ['Supplier reference', (row) => row.supplier_reference || '—'], ['Expires', (row) => row.expires_on || '—'],
    ['Status', (row) => statusBadge(stockStatus(row))],
  ],
};

const mockVouchers = {
  id: 'mock-vouchers', title: 'Mock preparation vouchers', description: 'Review individual vouchers from paid packages and Super Admin grants.', Icon: ClipboardList,
  itemName: 'mock voucher', addLabel: 'Allocate manually', canEdit: () => false, savedMessage: 'Mock test vouchers allocated.',
  empty: 'No mock test vouchers found.', searchPlaceholder: 'Voucher code, account number, or #ID', statuses: ['available', 'used', 'inactive', 'revoked'],
  read: fetchMockVouchers, save: grantMockVouchers, recordLabel: (row) => `mock voucher #${row.id}`,
  columns: [
    ['Voucher', (row) => `#${row.id}`], ['Student', account], ['Package', (row) => checkoutProductName(row.planCode)],
    ['Source', (row) => paymentSource(row.paymentId)], ['Status', (row) => statusBadge(row.status)],
    ['Allocated', (row) => formatRecordDate(row.allocatedAt)],
  ],
};

function VoucherDetail({ title, status, entries, onClose, children }) {
  const dialog = useRef(null);
  const heading = useId();
  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} aria-labelledby={heading} onCancel={(event) => { event.preventDefault(); onClose(); }}
    className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-2xl overflow-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-[#14171c] dark:text-zinc-100 sm:p-6">
    <header className="flex items-center gap-3">
      <Ticket aria-hidden="true" className="size-5 shrink-0 text-theme-primary dark:text-theme-dark-accent" />
      <h2 id={heading} className="flex-1 text-base font-extrabold sm:text-lg">{title}</h2>
      {statusBadge(status)}
      <button type="button" aria-label="Close details" onClick={onClose} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-2 dark:hover:bg-zinc-800"><X className="size-5" /></button>
    </header>
    <dl className="my-4 grid grid-cols-2 gap-x-4 gap-y-4 rounded-xl border border-slate-200 p-4 dark:border-zinc-700 sm:grid-cols-3">
      {entries.map(([label, value]) => <div key={label} className={`min-w-0 ${label === 'Voucher code' || label === 'Staff note' ? 'col-span-full' : ''}`}>
        <dt className="text-xs font-medium text-slate-600 dark:text-zinc-400">{label}</dt>
        <dd className={`mt-0.5 whitespace-pre-wrap wrap-anywhere text-sm font-semibold ${label === 'Voucher code' ? 'font-mono select-all' : ''}`}>{value ?? '—'}</dd>
      </div>)}
    </dl>
    {children && <footer className="flex justify-end">{children}</footer>}
  </dialog>;
}

function studentDetails(customer, userId) {
  return [['Student', customer?.name], ['User ID', `#${userId}`], ['Account number', formatAccountNumber(customer?.accountNumber) || null],
    ['Email', customer?.email], ['Phone', customer?.phone || null], ['Account status', customer ? customer.deleted ? 'Deleted' : 'Active' : null]];
}

function paymentDetails(row) {
  return [['Allocation source', paymentSource(row.paymentId)], ['Payment status', row.paymentArchivedAt ? 'Archived' : row.paymentStatus],
    ['Amount paid', row.paymentStatus === 'paid' ? amount(row) : null], ['Payment confirmed', row.paidAt ? formatRecordDate(row.paidAt) : null], ['Receipt reference', row.receiptReference]];
}

function PearsonDetails({ record, canManage, onClose, onEdit }) {
  const entries = [...studentDetails(record.customer, record.user_id), ['Exam', record.exam_type], ['Country', record.country_code],
    ['Plan code', record.planCode], ['Exam savings', `PKR ${recordNumber.format(record.discount_pkr)}`], ...paymentDetails(record),
    ['Requested', formatRecordDate(record.created_at)], ['Issued', record.issued_at ? formatRecordDate(record.issued_at) : null],
    ['Issued by', record.actor?.name ?? record.issuedBy], ['Expires', record.expires_on], ['Voucher code', record.voucher_code], ['Staff note', record.staff_note]];
  return <VoucherDetail title={`Pearson order #${record.id}`} status={record.status} entries={entries} onClose={onClose}>
    {canManage && pearsonOrders.canEdit(record) && <button type="button" className={primary} onClick={onEdit}>Manage voucher</button>}
  </VoucherDetail>;
}

function InventoryDetails({ record, onClose }) {
  return <VoucherDetail title={`Pearson inventory #${record.id}`} status={stockStatus(record)} onClose={onClose}
    entries={[["Exam", record.exam_type], ['Country', record.country_code], ['Expires', record.expires_on],
      ['Supplier reference', record.supplier_reference], ['Allocated order', record.order_id ? `#${record.order_id}` : null],
      ['Added', formatRecordDate(record.created_at)], ['Added by', record.actor?.name ?? record.created_by], ['Voucher code', record.code]]} />;
}

function MockDetails({ record, canManage, onClose, onChange }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const entries = [...studentDetails(record.customer, record.userId), ['Package', checkoutProductName(record.planCode)],
    ['Pack item', record.slot], ['Plan code', record.planCode], ...paymentDetails(record), ['Allocated by', record.actor?.name ?? record.allocatedBy],
    ['Allocated', formatRecordDate(record.allocatedAt)], ['Redeemed', record.redeemedAt ? formatRecordDate(record.redeemedAt) : null],
    ['Mock test ID', record.blueprintCode], ['Revoked', record.revokedAt ? formatRecordDate(record.revokedAt) : null],
    ['Voucher code', record.code], ['Staff note', record.staffNote]];
  async function revoke() {
    setBusy(true);
    try { await revokeMockVoucher(record.id); onChange(); }
    catch (failure) { setError(failure.message); setBusy(false); }
  }
  return <>
    <VoucherDetail title={`Mock voucher #${record.id}`} status={record.status} entries={entries} onClose={onClose}>
      {canManage && record.status === 'available' && <button type="button" className={`${actionClass} border border-rose-500/30 text-rose-700 dark:text-rose-300`}
        onClick={() => { setError(''); setConfirming(true); }}>Revoke voucher</button>}
    </VoucherDetail>
    {confirming && <ConfirmDeleteModal open native busy={busy} error={error} title="Revoke this mock voucher?"
      itemLabel={`Voucher #${record.id}`} message="The student will lose this unused mock test voucher."
      confirmLabel="Revoke voucher" busyLabel="Revoking…" onCancel={() => setConfirming(false)} onConfirm={revoke} />}
  </>;
}

function SwitchButton({ selected, onClick, children }) {
  return <button type="button" aria-pressed={selected} onClick={onClick}
    className={`${actionClass} cursor-pointer ${selected ? 'bg-theme-primary text-theme-on-primary' : 'text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800'}`}>{children}</button>;
}

export default function VouchersPanel({ canManage, canRecycle }) {
  const [view, setView] = useState('pearson');
  const [inventoryOpen, setInventoryOpen] = useState(false);
  return <div className="space-y-5">
    <nav aria-label="Voucher type" className="flex flex-wrap gap-2">
      <SwitchButton selected={view === 'pearson'} onClick={() => setView('pearson')}>Pearson Exam Vouchers</SwitchButton>
      <SwitchButton selected={view === 'mock'} onClick={() => setView('mock')}>Mock Test Vouchers</SwitchButton>
    </nav>
    {view === 'pearson' ? <>
      <nav aria-label="Pearson voucher views" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-zinc-800">
        <SwitchButton selected={!inventoryOpen} onClick={() => setInventoryOpen(false)}>Orders</SwitchButton>
        <SwitchButton selected={inventoryOpen} onClick={() => setInventoryOpen(true)}>Supplier Inventory</SwitchButton>
      </nav>
      {inventoryOpen ? <CommerceRecordsPanel key="inventory" definition={pearsonStock} Editor={PearsonStockEditor} Details={InventoryDetails} canManage={canManage} />
        : <CommerceRecordsPanel key="pearson" definition={pearsonOrders} Editor={VoucherEditor} Details={PearsonDetails} canManage={canManage} canRecycle={canRecycle} />}
    </> : <CommerceRecordsPanel key="mock" definition={mockVouchers} Editor={MockGrantEditor} Details={MockDetails} canManage={canRecycle} />}
  </div>;
}
