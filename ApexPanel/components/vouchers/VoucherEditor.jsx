import { useEffect, useId, useState } from 'react';
import { Ticket, UserRound } from 'lucide-react';
import { formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { EXAM_VOUCHER_TYPES } from '../../../backend/modules/vouchers/voucherTypes.js';
import { MOCK_PACK_SIZES } from '../../../backend/shared/subscriptionCheckout.js';
import { checkoutProductName } from '../../../backend/shared/checkoutProducts.js';
import { MAX_COMMERCE_INTEGER } from '../../../backend/shared/commerceRecords.js';
import { countryOptions } from '../../../frontend/src/utils/countryRegions';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { voucherStatusLabel } from '../../../frontend/src/components/common/voucherStatusLabel';
import CommerceRecordEditor from '../commerce/CommerceRecordEditor';
import { fieldClass, labelClass } from '../commerce/recordDisplay';
import { fetchPearsonStock } from './voucherApi';
import VoucherStudentPicker from './VoucherStudentPicker';

function initialDraft(record) {
  return {
    student: null,
    examType: record?.exam_type ?? EXAM_VOUCHER_TYPES[0],
    countryCode: record?.country_code ?? 'PK',
    discountPkr: record?.discount_pkr ?? 0,
    voucherCode: '', stockId: '', expiresOn: record?.expires_on?.slice(0, 10) ?? '',
    staffNote: record?.staff_note ?? '', status: record?.status ?? 'pending', supplierReference: '',
  };
}

function ExamFields({ draft, update, fixed }) {
  return <>
    <label className={labelClass}>Exam
      <select className={fieldClass} disabled={fixed} value={draft.examType} onChange={(event) => update('examType', event.target.value)}>
        {[...new Set([draft.examType, ...EXAM_VOUCHER_TYPES])].map((type) => <option key={type} value={type}>{type}</option>)}
      </select>
    </label>
    <label className={labelClass}>Country
      <select className={fieldClass} disabled={fixed} value={draft.countryCode} onChange={(event) => update('countryCode', event.target.value)}>
        {!countryOptions.some(({ id }) => id === draft.countryCode) && <option value={draft.countryCode}>{draft.countryCode}</option>}
        {countryOptions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  </>;
}

function CodeField({ draft, update, required }) {
  return <label className={labelClass}>Supplier-issued code
    <input className={fieldClass} maxLength={80} autoComplete="off" spellCheck={false} required={required}
      disabled={Boolean(draft.stockId)} value={draft.voucherCode} onChange={(event) => update('voucherCode', event.target.value)} />
  </label>;
}

function ExpiryField({ draft, update }) {
  return <label className={labelClass}>Supplier expiry date
    <input className={fieldClass} type="date" disabled={Boolean(draft.stockId)} value={draft.expiresOn} onChange={(event) => update('expiresOn', event.target.value)} />
  </label>;
}

function InventoryField({ draft, update }) {
  const listId = useId();
  const [stock, setStock] = useState(null);
  const { examType, countryCode } = draft;
  useEffect(() => {
    const controller = new AbortController();
    fetchPearsonStock({ available: true, examType, countryCode, pageSize: 50, signal: controller.signal }).then(({ items }) => {
      if (!controller.signal.aborted) setStock({ examType, countryCode, items });
    }).catch(() => { if (!controller.signal.aborted) setStock({ examType, countryCode, items: [] }); });
    return () => controller.abort();
  }, [examType, countryCode]);
  const matches = stock?.examType === examType && stock.countryCode === countryCode ? stock.items : null;
  return <label className={labelClass}>Inventory ID
    <input className={fieldClass} inputMode="numeric" list={listId} disabled={Boolean(draft.voucherCode)}
      value={draft.stockId} onChange={(event) => update('stockId', event.target.value)} />
    <datalist id={listId}>{matches?.map((item) => <option key={item.id} value={item.id} label={`${item.code}${item.expires_on ? ` · ${item.expires_on}` : ''}`} />)}</datalist>
    <span className="mt-1.5 flex min-h-4 items-center text-xs font-normal text-slate-600 dark:text-zinc-400">
      {matches ? 'Choose a matching inventory ID or enter a code below.' : <Shimmer className="h-3 w-40" />}
    </span>
  </label>;
}

function VoucherFields({ draft, update, record }) {
  const fixed = Boolean(record?.paymentId || record?.voucher_code);
  return <>
    {record?.customer && <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-zinc-900">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-slate-600 dark:bg-zinc-800 dark:text-zinc-300"><UserRound aria-hidden="true" className="size-4" /></span>
      <div className="min-w-0"><p className="text-sm font-bold wrap-anywhere">{record.customer.name}</p><p className="text-xs wrap-anywhere text-slate-600 dark:text-zinc-400">{record.customer.email}</p></div>
    </div>}
    <div className="grid gap-4 rounded-2xl border border-slate-200 p-4 sm:grid-cols-2 dark:border-zinc-800">
      {record ? <label className={labelClass}>Student account number
        <input className={fieldClass} readOnly value={formatAccountNumber(record.accountNumber)} />
      </label> : <div className="sm:col-span-2"><VoucherStudentPicker student={draft.student} onSelect={(value) => update('student', value)} /></div>}
      <ExamFields draft={draft} update={update} fixed={fixed} />
      <label className={labelClass}>Savings in PKR
        <input className={fieldClass} type="number" min="0" max={MAX_COMMERCE_INTEGER} step="1" readOnly={fixed} required
          value={draft.discountPkr} onChange={(event) => update('discountPkr', event.target.value)} />
      </label>
    </div>
    <div className="space-y-4 rounded-2xl border border-slate-200 p-4 dark:border-zinc-800">
      {draft.status === 'pending' && <>
        <InventoryField draft={draft} update={update} />
        <CodeField draft={draft} update={update} />
      </>}
      <div className="grid gap-4 sm:grid-cols-2">
        <ExpiryField draft={draft} update={update} />
        {record && <label className={labelClass}>Status
          <select className={fieldClass} value={draft.status} onChange={(event) => update('status', event.target.value)}>
            <option value={record.status}>{voucherStatusLabel(record.status)}</option>
            {record.status === 'pending' && <option value="cancelled">Cancelled</option>}
            {record.status === 'issued' && <option value="used">Used</option>}
          </select>
        </label>}
      </div>
    </div>
    <label className={labelClass}>Staff note
      <textarea className={fieldClass} rows={3} maxLength={500} value={draft.staffNote} onChange={(event) => update('staffNote', event.target.value)} />
    </label>
  </>;
}

function prepareSave(draft, record) {
  if (!record && !draft.student?.accountNumber) return { error: 'Search for and select a student.' };
  const issuing = draft.status === 'pending' && Boolean(draft.voucherCode.trim() || draft.stockId.trim());
  if (!record && !issuing) return { error: 'Choose a stock voucher or enter the supplier-issued code.' };
  const fields = {
    examType: draft.examType, countryCode: draft.countryCode, discountPkr: Number(draft.discountPkr), expiresOn: draft.expiresOn,
    staffNote: draft.staffNote, status: draft.status,
    ...(issuing && { voucherCode: draft.voucherCode.trim(), stockId: draft.stockId.trim() }),
    ...(!record && { accountNumber: draft.student.accountNumber }),
  };
  if (issuing) {
    const name = draft.student?.name ?? record?.customer?.name ?? 'the student';
    const account = formatAccountNumber(draft.student?.accountNumber ?? record?.accountNumber);
    return { fields, prompt: { title: 'Issue Pearson voucher?',
      description: `Issue the code to ${name}${account ? ` (${account})` : ''} and notify them.`, confirmLabel: 'Issue voucher', icon: Ticket } };
  }
  if (draft.status !== record.status) return { fields, prompt: { title: `Mark voucher ${draft.status}?`,
    description: `This will mark Pearson order #${record.id} as ${draft.status}.`, confirmLabel: 'Update status', icon: Ticket } };
  return { fields };
}

export default function VoucherEditor(props) {
  return <CommerceRecordEditor {...props} title={props.record ? `Manage Pearson order #${props.record.id}` : 'Issue Pearson voucher manually'}
    saveLabel="Continue" initialDraft={initialDraft} prepareSave={prepareSave} Fields={VoucherFields} />;
}

function StockFields({ draft, update }) {
  return <>
    <div className="grid gap-4 sm:grid-cols-2"><ExamFields draft={draft} update={update} /></div>
    <CodeField draft={draft} update={update} required />
    <ExpiryField draft={draft} update={update} />
    <label className={labelClass}>Supplier reference
      <input className={fieldClass} maxLength={120} value={draft.supplierReference} onChange={(event) => update('supplierReference', event.target.value)} />
    </label>
  </>;
}

export function PearsonStockEditor(props) {
  return <CommerceRecordEditor {...props} title="Add Pearson voucher to inventory" saveLabel="Save voucher"
    initialDraft={initialDraft} prepareSave={(fields) => ({ fields })} Fields={StockFields} />;
}

function GrantFields({ draft, update }) {
  return <>
    <VoucherStudentPicker student={draft.student} onSelect={(value) => update('student', value)} />
    <fieldset>
      <legend className={labelClass}>Mock package</legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {Object.keys(MOCK_PACK_SIZES).map((code) => <label key={code} className="relative min-w-0">
          <input type="radio" name="mock-package" value={code} checked={draft.planCode === code} onChange={() => update('planCode', code)} className="peer sr-only" />
          <span className="flex min-h-14 cursor-pointer items-center justify-center rounded-xl border border-slate-200 px-2 text-center text-xs font-bold text-slate-700 peer-checked:border-theme-primary peer-checked:bg-theme-accent-soft peer-checked:text-theme-secondary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-theme-primary sm:text-sm dark:border-zinc-700 dark:text-zinc-200 dark:peer-checked:border-theme-dark-accent dark:peer-checked:bg-white/10 dark:peer-checked:text-theme-dark-accent">{checkoutProductName(code)}</span>
        </label>)}
      </div>
    </fieldset>
    <label className={labelClass}>Reason for manual allocation
      <textarea className={fieldClass} rows={3} maxLength={500} required value={draft.staffNote} onChange={(event) => update('staffNote', event.target.value)} />
    </label>
  </>;
}

function prepareGrant(draft) {
  if (!draft.student?.accountNumber) return { error: 'Search for and select a student.' };
  if (!draft.staffNote.trim()) return { error: 'Enter the reason for the manual allocation.' };
  const { student, planCode, staffNote, grantKey } = draft;
  const fields = { accountNumber: student.accountNumber, planCode, staffNote, grantKey };
  return { fields, prompt: { title: 'Allocate mock vouchers?',
    description: `Grant ${checkoutProductName(planCode)} to ${student.name} (${formatAccountNumber(student.accountNumber)}) without payment. The student will be notified.`,
    confirmLabel: 'Allocate vouchers', icon: Ticket } };
}

export function MockGrantEditor(props) {
  return <CommerceRecordEditor {...props} title="Manually allocate mock vouchers" saveLabel="Continue"
    initialDraft={() => ({ student: null, planCode: 'mock-1', staffNote: '', grantKey: crypto.randomUUID() })}
    prepareSave={prepareGrant} Fields={GrantFields} />;
}
