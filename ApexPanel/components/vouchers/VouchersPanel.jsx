import { useState } from 'react';
import { Archive, Check, ClipboardList, GraduationCap, PencilLine, ReceiptText, Ticket } from 'lucide-react';
import { formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { checkoutProductName } from '../../../backend/shared/checkoutProducts.js';
import { ApexPanelPageHeading } from '../ApexPanelPagePin';
import CommerceRecordsPanel from '../commerce/CommerceRecordsPanel';
import { formatRecordDate } from '../commerce/recordDisplay';
import { changeVoucherTrash, fetchExamVoucherOrders, fetchMockVouchers, fetchPearsonStock, grantMockVouchers,
  saveExamVoucherOrder, savePearsonStock } from './voucherApi';
import VoucherEditor, { MockGrantEditor, PearsonStockEditor } from './VoucherEditor';
import { InventoryDetails, MockDetails, PearsonDetails, pearsonOrderEditable, stockStatus } from './VoucherDetails';

const idText = (id) => <span className="font-mono text-xs font-semibold text-slate-700 dark:text-zinc-300">#{id}</span>;
const paymentSource = (id) => {
  const Icon = id ? ReceiptText : PencilLine;
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-700 dark:text-zinc-300">
    <Icon className="size-3.5 text-slate-500 dark:text-zinc-400" aria-hidden="true" />{id ? `Payment #${id}` : 'Manual'}
  </span>;
};
const account = (row) => row.customer
  ? <><span className="block font-bold wrap-anywhere text-slate-950 dark:text-white">{row.customer.name}</span>
    <span className="font-mono text-xs text-slate-600 dark:text-zinc-400">{formatAccountNumber(row.customer.accountNumber)}</span></>
  : <span className="font-semibold">User #{row.user_id ?? row.userId}</span>;
const mainText = (value) => <span className="font-semibold text-slate-950 dark:text-zinc-100">{value}</span>;

const pearsonOrders = {
  id: 'pearson-orders', title: 'Pearson orders', description: 'Review paid requests and issue Pearson booking codes.',
  itemName: 'voucher order', addLabel: 'Issue voucher manually', editLabel: (row) => `Manage Pearson order ${row.id}`,
  canEdit: pearsonOrderEditable, getStatus: (row) => row.status, savedMessage: 'Pearson voucher order saved.', empty: 'No Pearson voucher orders found.',
  searchPlaceholder: 'Code, account number, or order', statuses: ['pending', 'issued', 'used', 'cancelled'],
  read: fetchExamVoucherOrders, save: saveExamVoucherOrder, changeTrash: changeVoucherTrash, recordLabel: (row) => `Pearson order #${row.id}`,
  trashMessage: 'The order will move to the Recycle Bin and its code will be hidden from My Vouchers.',
  restoreMessage: 'The student will regain access to this order from My Vouchers.',
  purgeMessage: 'The order will be removed. Any assigned inventory code stays reserved.',
  columns: [
    ['Student', account], ['Order', (row) => idText(row.id)], ['Exam', (row) => row.exam_type],
    ['Source', (row) => paymentSource(row.paymentId)], ['Requested', (row) => formatRecordDate(row.created_at)],
  ],
};

const pearsonStock = {
  id: 'pearson-inventory', title: 'Supplier inventory', description: 'Track supplier codes and availability for Pearson orders.',
  itemName: 'inventory voucher', addLabel: 'Add supplier code', canEdit: () => false, getStatus: stockStatus, savedMessage: 'Pearson voucher added to inventory.',
  empty: 'No supplier codes found.', searchPlaceholder: 'Code, supplier ref, or inventory ID',
  read: fetchPearsonStock, save: savePearsonStock, recordLabel: (row) => `inventory voucher #${row.id}`,
  columns: [
    ['Exam', (row) => mainText(row.exam_type)], ['Inventory ID', (row) => idText(row.id)], ['Country', (row) => row.country_code],
    ['Supplier reference', (row) => row.supplier_reference || '—'], ['Expires', (row) => row.expires_on || '—'],
  ],
};

const mockVouchers = {
  id: 'mock-vouchers', title: 'Mock voucher allocations', description: 'Track vouchers issued from paid packages and manual grants.',
  itemName: 'mock voucher', addLabel: 'Allocate manually', canEdit: () => false, getStatus: (row) => row.status, savedMessage: 'Mock test vouchers allocated.',
  empty: 'No mock test vouchers found.', searchPlaceholder: 'Code, account number, or voucher', statuses: ['available', 'used', 'inactive', 'revoked'],
  read: fetchMockVouchers, save: grantMockVouchers, recordLabel: (row) => `mock voucher #${row.id}`,
  columns: [
    ['Student', account], ['Voucher', (row) => idText(row.id)], ['Package', (row) => checkoutProductName(row.planCode)],
    ['Source', (row) => paymentSource(row.paymentId)], ['Allocated', (row) => formatRecordDate(row.allocatedAt)],
  ],
};

function VoucherTypeButton({ selected, onClick, icon: Icon, label, description }) {
  return <button type="button" aria-pressed={selected} onClick={onClick}
    className={`group flex min-h-19 min-w-0 cursor-pointer items-center gap-2.5 rounded-2xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary sm:gap-3 sm:p-4 ${selected
      ? 'border-theme-primary/45 bg-theme-accent-soft dark:bg-theme-primary/10'
      : 'border-slate-200 bg-white hover:border-theme-primary/45 hover:bg-slate-50 dark:border-zinc-800 dark:bg-[#14171c] dark:hover:border-theme-dark-accent/45'}`}>
    <span className={`grid size-9 shrink-0 place-items-center rounded-xl sm:size-11 ${selected
      ? 'bg-white text-theme-secondary shadow-sm dark:bg-white/10 dark:text-theme-dark-accent'
      : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300'}`}><Icon aria-hidden="true" className="size-4.5 sm:size-5" /></span>
    <span className="min-w-0 flex-1">
      <span className="block text-xs leading-tight font-bold text-slate-950 sm:text-sm dark:text-zinc-100">{label}</span>
      <span className="mt-1 hidden text-xs text-slate-600 sm:block dark:text-zinc-400">{description}</span>
    </span>
    {selected && <span className="hidden size-6 shrink-0 place-items-center rounded-full bg-theme-primary text-theme-on-primary sm:grid">
      <Check aria-hidden="true" className="size-3.5" />
    </span>}
  </button>;
}

function PearsonNavigation({ inventoryOpen, setInventoryOpen }) {
  return <nav aria-label="Pearson voucher views" className="flex flex-wrap gap-x-4 sm:gap-x-6">
    {[[false, 'Orders', ReceiptText], [true, 'Supplier inventory', Archive]].map(([value, label, Icon]) => {
      const active = value === inventoryOpen;
      return <button key={label} type="button" aria-pressed={active} onClick={() => setInventoryOpen(value)}
        className={`inline-flex min-h-12 cursor-pointer items-center gap-2 border-b-2 px-1 text-sm font-bold focus-visible:outline-2 focus-visible:outline-theme-primary ${active
          ? 'border-theme-primary text-theme-secondary dark:text-theme-dark-accent'
          : 'border-transparent text-slate-600 hover:text-slate-950 dark:text-zinc-400 dark:hover:text-zinc-100'}`}>
        <Icon aria-hidden="true" className="size-4" />{label}
      </button>;
    })}
  </nav>;
}

export default function VouchersPanel({ canSeePearson, canSeeMock, canManagePearson, canManageMock, canRecycle }) {
  const [selectedType, setSelectedType] = useState('pearson');
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const showPearson = canSeePearson && (selectedType === 'pearson' || !canSeeMock);
  const showMock = canSeeMock && !showPearson;
  return <div className="min-w-0 space-y-4 sm:space-y-5">
    <header className="flex items-center gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-theme-primary/20 bg-theme-accent-soft text-theme-secondary dark:bg-white/5 dark:text-theme-dark-accent">
        <Ticket aria-hidden="true" className="size-5" />
      </span>
      <ApexPanelPageHeading className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl dark:text-white">Vouchers</ApexPanelPageHeading>
    </header>
    <nav aria-label="Voucher type" className="grid grid-cols-2 gap-2 sm:gap-3">
      {canSeePearson && <VoucherTypeButton selected={showPearson} onClick={() => setSelectedType('pearson')} icon={GraduationCap}
        label="Pearson Exam Vouchers" description="Official exam bookings" />}
      {canSeeMock && <VoucherTypeButton selected={showMock} onClick={() => setSelectedType('mock')} icon={ClipboardList}
        label="Mock Test Vouchers" description="Practice test access" />}
    </nav>
    <div className="overflow-hidden rounded-[1.25rem] border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-[#14171c]">
      {showPearson && <div className="border-b border-slate-100 px-4 sm:px-5 dark:border-zinc-800">
        <PearsonNavigation inventoryOpen={inventoryOpen} setInventoryOpen={setInventoryOpen} />
      </div>}
      {showPearson && (inventoryOpen
        ? <CommerceRecordsPanel key="inventory" definition={pearsonStock} Editor={PearsonStockEditor} Details={InventoryDetails} canManage={canManagePearson} />
        : <CommerceRecordsPanel key="pearson" definition={pearsonOrders} Editor={VoucherEditor} Details={PearsonDetails} canManage={canManagePearson} canRecycle={canRecycle} />)}
      {showMock && <CommerceRecordsPanel key="mock" definition={mockVouchers} Editor={MockGrantEditor} Details={MockDetails} canManage={canManageMock} />}
    </div>
  </div>;
}
