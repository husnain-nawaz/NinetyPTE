import { Ticket } from 'lucide-react';
import { accountKeyFromNumber, formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { EXAM_VOUCHER_TYPES } from '../../../backend/modules/vouchers/voucherTypes';
import { MAX_COMMERCE_INTEGER } from '../../../backend/shared/commerceRecords';
import { countryOptions } from '../../../frontend/src/utils/countryRegions';
import CommerceRecordEditor from '../commerce/CommerceRecordEditor';
import { fieldClass, labelClass } from '../commerce/recordDisplay';

function initialDraft(record) {
  return {
    accountNumber: formatAccountNumber(record?.accountNumber),
    examType: record?.exam_type ?? EXAM_VOUCHER_TYPES[0],
    countryCode: record?.country_code ?? 'PK',
    discountPkr: record?.discount_pkr ?? 0,
    voucherCode: '',
  };
}

function VoucherFields({ draft, update, record }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Account number
          <input className={fieldClass} inputMode="numeric" maxLength={13} required={!record} readOnly={Boolean(record)} value={draft.accountNumber} onChange={(event) => update('accountNumber', event.target.value)} />
        </label>
        <label className={labelClass}>
          Exam
          <select className={fieldClass} value={draft.examType} onChange={(event) => update('examType', event.target.value)}>
            {!EXAM_VOUCHER_TYPES.includes(draft.examType) && <option value={draft.examType}>{draft.examType}</option>}
            {EXAM_VOUCHER_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
        </label>
        <label className={labelClass}>
          Country
          <select className={fieldClass} value={draft.countryCode} onChange={(event) => update('countryCode', event.target.value)}>
            {!countryOptions.some(({ id }) => id === draft.countryCode) && <option value={draft.countryCode}>{draft.countryCode}</option>}
            {countryOptions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className={labelClass}>
          Savings in PKR
          <input className={fieldClass} type="number" min="0" max={MAX_COMMERCE_INTEGER} step="1" required value={draft.discountPkr} onChange={(event) => update('discountPkr', event.target.value)} />
        </label>
      </div>
      {record?.status !== 'issued' && (
        <label className={labelClass}>
          Supplier-issued voucher code
          <input className={fieldClass} maxLength={80} autoComplete="off" spellCheck={false} required={!record} value={draft.voucherCode} onChange={(event) => update('voucherCode', event.target.value)} />
          <span className="mt-1.5 block font-normal text-slate-600 dark:text-zinc-400">
            {record ? 'Add the supplied code to mark this order issued.' : 'Enter the code supplied for this exam and user.'}
          </span>
        </label>
      )}
    </>
  );
}

function prepareSave(draft, record) {
  if (!record && !accountKeyFromNumber(draft.accountNumber)) return { error: 'Enter a valid 12-digit account number.' };
  const fields = {
    examType: draft.examType,
    countryCode: draft.countryCode,
    discountPkr: Number(draft.discountPkr),
    voucherCode: draft.voucherCode.trim(),
    ...(!record && { accountNumber: draft.accountNumber.trim() }),
  };
  if (fields.voucherCode) {
    return {
      fields,
      prompt: {
        title: 'Issue voucher?',
        description: draft.accountNumber ? `This will issue the voucher for account ${formatAccountNumber(draft.accountNumber.trim().replace(/^#/, ''))}.` : 'This will issue the voucher for this order.',
        confirmLabel: 'Issue voucher',
        icon: Ticket,
      },
    };
  }
  if (!record) return { error: 'Enter the voucher code supplied for this exam.' };
  return { fields };
}

export default function VoucherEditor({ record, onSave, onClose }) {
  return (
    <CommerceRecordEditor
      record={record}
      onSave={onSave}
      onClose={onClose}
      title={record ? 'Edit Voucher Order' : 'Add Voucher'}
      saveLabel="Save Voucher"
      initialDraft={initialDraft}
      prepareSave={prepareSave}
      Fields={VoucherFields}
    />
  );
}
