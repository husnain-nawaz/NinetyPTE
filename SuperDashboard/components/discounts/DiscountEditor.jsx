import { Pause, Play } from 'lucide-react';
import { MAX_COMMERCE_INTEGER } from '../../../backend/shared/commerceRecords';
import { toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets';
import AdminDateTimeField from '../AdminDateTimeField';
import CommerceRecordEditor from '../commerce/CommerceRecordEditor';
import { fieldClass, labelClass } from '../commerce/recordDisplay';

function initialDraft(record) {
  return {
    code: record?.code ?? '',
    discountType: record?.discount_type ?? 'percent',
    discountValue: record?.discount_value ?? '',
    maxUses: record?.max_uses ?? '',
    maxUsesPerUser: record?.max_uses_per_user ?? '',
    startsAt: toDatetimeLocalValue(record?.starts_at),
    expiresAt: toDatetimeLocalValue(record?.expires_at),
    enabled: record ? Boolean(Number(record.is_active)) : true,
  };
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
        <label className={labelClass}>
          Maximum uses per user
          <input className={fieldClass} type="number" min="1" max={MAX_COMMERCE_INTEGER} step="1" placeholder="Unlimited" value={draft.maxUsesPerUser} onChange={(event) => update('maxUsesPerUser', event.target.value)} />
        </label>
        <AdminDateTimeField label="Starts at" value={draft.startsAt} onChange={(value) => update('startsAt', value)} />
        <AdminDateTimeField label="Expires at" value={draft.expiresAt} onChange={(value) => update('expiresAt', value)} />
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={draft.enabled} onChange={(event) => update('enabled', event.target.checked)} />
        Enable discount code
      </label>
    </>
  );
}

function prepareSave(draft, record) {
  const fields = {
    discountType: draft.discountType,
    discountValue: draft.discountValue,
    maxUses: draft.maxUses === '' ? null : Number(draft.maxUses),
    maxUsesPerUser: draft.maxUsesPerUser === '' ? null : Number(draft.maxUsesPerUser),
    startsAt: draft.startsAt === toDatetimeLocalValue(record?.starts_at)
      ? record?.starts_at ?? null
      : draft.startsAt ? new Date(draft.startsAt).toISOString() : null,
    expiresAt: draft.expiresAt === toDatetimeLocalValue(record?.expires_at)
      ? record?.expires_at ?? null
      : draft.expiresAt ? new Date(draft.expiresAt).toISOString() : null,
    enabled: draft.enabled,
    ...(!record && { code: draft.code.trim() }),
  };
  if (fields.startsAt && fields.expiresAt && Date.parse(fields.startsAt) >= Date.parse(fields.expiresAt)) {
    return { error: 'Expiry must be later than the start date.' };
  }
  if (fields.enabled === Boolean(Number(record?.is_active))) return { fields };

  const action = fields.enabled ? (record ? 'Resume' : 'Activate') : 'Pause';
  return {
    fields,
    prompt: {
      title: `${action} discount code?`,
      description: fields.enabled
        ? `Customers can redeem ${draft.code} within its expiry and usage limits.`
        : `Customers will be unable to redeem ${draft.code} until it is resumed.`,
      confirmLabel: `${action} discount`,
      icon: fields.enabled ? Play : Pause,
    },
  };
}

export default function DiscountEditor({ record, onSave, onClose }) {
  return (
    <CommerceRecordEditor
      record={record}
      onSave={onSave}
      onClose={onClose}
      title={record ? 'Edit Discount Code' : 'Create Discount Code'}
      saveLabel="Save Discount"
      initialDraft={initialDraft}
      prepareSave={prepareSave}
      Fields={DiscountFields}
    />
  );
}
