import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Pause, Play, Ticket, X } from 'lucide-react';
import { EXAM_VOUCHER_TYPES, MAX_COMMERCE_INTEGER } from '../../backend/shared/commerceRecords';
import { toDatetimeLocalValue } from '../../frontend/src/promotions/promoPresets';
import { countryOptions } from '../../frontend/src/utils/countryRegions';
import AccountConfirmationDialog from './AccountConfirmationDialog';
import AdminDateTimeField from './AdminDateTimeField';

const fieldClass = 'mt-1 block w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100';
const labelClass = 'block text-xs font-bold';

function initialDraft(view, record) {
  if (view === 'vouchers') return {
    userId: record?.user_id ?? '',
    examType: record?.exam_type ?? EXAM_VOUCHER_TYPES[0],
    countryCode: record?.country_code ?? 'PK',
    discountPkr: record?.discount_pkr ?? 0,
    voucherCode: '',
  };
  return {
    code: record?.code ?? '',
    discountType: record?.discount_type ?? 'percent',
    discountValue: record?.discount_value ?? '',
    maxUses: record?.max_uses ?? '',
    expiresAt: toDatetimeLocalValue(record?.expires_at),
    enabled: record ? Boolean(Number(record.is_active)) : true,
  };
}

function VoucherFields({ draft, update, record }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          User ID
          <input className={fieldClass} type="number" min="1" max={MAX_COMMERCE_INTEGER} step="1" required readOnly={Boolean(record)} value={draft.userId} onChange={(event) => update('userId', event.target.value)} />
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

function DiscountFields({ draft, update, record }) {
  return (
    <>
      <label className={labelClass}>
        Discount code
        <input
          className={fieldClass}
          required
          readOnly={Boolean(record)}
          maxLength={48}
          pattern={record ? undefined : '[A-Za-z0-9][A-Za-z0-9_\\-]{0,47}'}
          placeholder="WELCOME15"
          autoComplete="off"
          value={draft.code}
          onChange={(event) => update('code', event.target.value.toUpperCase())}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Discount type
          <select className={fieldClass} value={draft.discountType} onChange={(event) => update('discountType', event.target.value)}>
            <option value="percent">Percentage</option>
            <option value="fixed">Fixed amount</option>
          </select>
        </label>
        <label className={labelClass}>
          {draft.discountType === 'percent' ? 'Percentage' : 'Fixed amount'}
          <input className={fieldClass} type="number" min="0.01" max={draft.discountType === 'percent' ? 100 : 999999.99} step="0.01" required value={draft.discountValue} onChange={(event) => update('discountValue', event.target.value)} />
        </label>
        <label className={labelClass}>
          Maximum uses
          <input className={fieldClass} type="number" min="1" max={MAX_COMMERCE_INTEGER} step="1" placeholder="Unlimited" value={draft.maxUses} onChange={(event) => update('maxUses', event.target.value)} />
        </label>
        <AdminDateTimeField label="Expires at" value={draft.expiresAt} onChange={(value) => update('expiresAt', value)} />
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={draft.enabled} onChange={(event) => update('enabled', event.target.checked)} />
        Enable discount code
      </label>
    </>
  );
}

export default function CommerceRecordEditor({ view, record, onSave, onClose }) {
  const [draft, setDraft] = useState(() => initialDraft(view, record));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const dialogRef = useRef(null);
  const titleId = useId();
  const voucher = view === 'vouchers';
  const title = record
    ? voucher ? 'Edit Voucher Order' : 'Edit Discount Code'
    : voucher ? 'Add Voucher' : 'Create Discount Code';

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const update = (key, value) => {
    setError('');
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const close = () => {
    dialogRef.current?.close();
    onClose();
  };

  async function save(fields) {
    setError('');
    setSaving(true);
    try {
      await onSave(fields, record?.id);
      close();
    } catch (failure) {
      setError(failure.message || 'Unable to save the record.');
      setSaving(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (saving || confirmation) return;
    setError('');

    if (voucher) {
      const fields = {
        examType: draft.examType,
        countryCode: draft.countryCode,
        discountPkr: Number(draft.discountPkr),
        voucherCode: draft.voucherCode.trim(),
        ...(!record && { userId: Number(draft.userId) }),
      };
      if (fields.voucherCode) {
        setConfirmation({
          fields,
          title: 'Issue voucher?',
          description: `This will mark the voucher order for user #${draft.userId} as issued.`,
          confirmLabel: 'Issue voucher',
          icon: Ticket,
        });
        return;
      }
      if (!record) {
        setError('Enter the voucher code supplied for this exam.');
        return;
      }
      save(fields);
      return;
    }

    const fields = {
      discountType: draft.discountType,
      discountValue: draft.discountValue,
      maxUses: draft.maxUses === '' ? null : Number(draft.maxUses),
      expiresAt: draft.expiresAt === toDatetimeLocalValue(record?.expires_at)
        ? record?.expires_at ?? null
        : draft.expiresAt ? new Date(draft.expiresAt).toISOString() : null,
      enabled: draft.enabled,
      ...(!record && { code: draft.code.trim() }),
    };
    if (fields.enabled !== Boolean(Number(record?.is_active))) {
      const action = fields.enabled ? (record ? 'Resume' : 'Activate') : 'Pause';
      setConfirmation({
        fields,
        title: `${action} discount code?`,
        description: fields.enabled
          ? `Customers can redeem ${draft.code} within its expiry and usage limits.`
          : `Customers will be unable to redeem ${draft.code} until it is resumed.`,
        confirmLabel: `${action} discount`,
        icon: fields.enabled ? Play : Pause,
      });
      return;
    }
    save(fields);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving && !confirmation) close();
      }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-[#14171c] dark:text-zinc-100"
    >
      <form onSubmit={submit} className="flex max-h-[calc(100dvh-1.5rem)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-zinc-700">
          <h2 id={titleId} className="text-base font-extrabold">{title}</h2>
          <button type="button" onClick={close} disabled={saving} aria-label="Close editor" className="grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-zinc-800">
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-5">
          <fieldset disabled={saving} className="space-y-4">
            {voucher ? <VoucherFields draft={draft} update={update} record={record} /> : <DiscountFields draft={draft} update={update} record={record} />}
          </fieldset>
          {error && <p role="alert" className="mt-3 text-sm font-medium text-rose-700 dark:text-rose-400">{error}</p>}
        </div>
        <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-zinc-700">
          <button type="button" onClick={close} disabled={saving} className="cursor-pointer rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800">Cancel</button>
          <button type="submit" disabled={saving} className="cursor-pointer rounded-lg bg-theme-primary px-4 py-2 text-sm font-bold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover disabled:opacity-50">
            {saving ? 'Saving…' : voucher ? 'Save Voucher' : 'Save Discount'}
          </button>
        </footer>
      </form>
      {confirmation && (
        <AccountConfirmationDialog
          title={confirmation.title}
          description={confirmation.description}
          confirmLabel={confirmation.confirmLabel}
          icon={confirmation.icon}
          onCancel={() => setConfirmation(null)}
          onConfirm={() => {
            setConfirmation(null);
            save(confirmation.fields);
          }}
        />
      )}
    </dialog>
  );
}
