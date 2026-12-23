import { Pause, Play } from 'lucide-react';
import { MAX_COMMERCE_INTEGER, readCommerceRecordId } from '../../../backend/shared/commerceRecords';
import { DEFAULT_NEW_USER_DAYS, DISCOUNT_AUDIENCES, MAX_NEW_USER_DAYS, MAX_SELECTED_DISCOUNT_USERS } from '../../../backend/shared/discountAudience';
import { toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets';
import AdminDateRangeField from '../AdminDateRangeField';
import CommerceRecordEditor from '../commerce/CommerceRecordEditor';
import { fieldClass, labelClass } from '../commerce/recordDisplay';

function initialDraft(record) {
  const startsAt = toDatetimeLocalValue(record?.starts_at);
  const expiresAt = toDatetimeLocalValue(record?.expires_at);
  return {
    code: record?.code ?? '',
    discountType: record?.discount_type ?? 'percent',
    discountValue: record?.discount_value ?? '',
    maxUses: record?.max_uses ?? '',
    maxUsesPerUser: record ? record.max_uses_per_user ?? '' : 1,
    audience: record?.audience ?? 'everyone',
    newUserDays: record?.new_user_days ?? DEFAULT_NEW_USER_DAYS,
    eligibleUserIds: record?.eligible_user_ids?.join(', ') ?? '',
    startDate: startsAt.slice(0, 10),
    startTime: startsAt.slice(11, 16),
    expiryDate: expiresAt.slice(0, 10),
    expiryTime: expiresAt.slice(11, 16),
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
          <input className={fieldClass} type="number" min="1" max={MAX_COMMERCE_INTEGER} step="1" placeholder="Unlimited" readOnly={draft.audience === 'new_users'} value={draft.audience === 'new_users' ? 1 : draft.maxUsesPerUser} onChange={(event) => update('maxUsesPerUser', event.target.value)} />
        </label>
      </div>
      <div className="space-y-2">
        <AdminDateRangeField title="Discount validity dates" label="Validity dates"
          dateFrom={draft.startDate} dateThrough={draft.expiryDate} emptyLabel="No date limit" allowOpenEnds
          onRangeChange={(from, through) => { update('startDate', from); update('expiryDate', through); }} />
        {(draft.startDate || draft.expiryDate) && (
          <fieldset>
            <legend className="text-xs text-slate-600 dark:text-zinc-400">Times use {Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'}</legend>
            <div className="mt-1 grid grid-cols-2 gap-3">
              {draft.startDate && <label className={labelClass}>Start time
                <input type="time" required className={`${fieldClass} dark:scheme-dark`} value={draft.startTime} onChange={(event) => update('startTime', event.target.value)} />
              </label>}
              {draft.expiryDate && <label className={labelClass}>Expiry time
                <input type="time" required className={`${fieldClass} dark:scheme-dark`} value={draft.expiryTime} onChange={(event) => update('expiryTime', event.target.value)} />
              </label>}
            </div>
          </fieldset>
        )}
      </div>
      <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-zinc-800">
        <label className={labelClass}>
          Who can use this code?
          <select className={fieldClass} value={draft.audience} onChange={(event) => update('audience', event.target.value)}>
            {Object.entries(DISCOUNT_AUDIENCES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {draft.audience === 'new_users' && <label className={labelClass}>
          Use within this many days of sign-up
          <input className={fieldClass} type="number" required min="1" max={MAX_NEW_USER_DAYS} step="1" value={draft.newUserDays} onChange={(event) => update('newUserDays', event.target.value)} />
          <span className="text-xs font-normal text-slate-600 dark:text-zinc-400">Accounts qualify before their first plan purchase and can use one new-user discount across all codes.</span>
        </label>}
        {draft.audience === 'returning_buyers' && <p className="text-xs text-slate-600 dark:text-zinc-400">Requires an earlier paid subscription. Expired subscriptions qualify when their payment is still paid.</p>}
        {draft.audience === 'selected_users' && <label className={labelClass}>
          Eligible account IDs
          <textarea className={fieldClass} required rows={3} maxLength={MAX_SELECTED_DISCOUNT_USERS * 12} value={draft.eligibleUserIds} onChange={(event) => update('eligibleUserIds', event.target.value)} placeholder="123, 456" />
          <span className="text-xs font-normal text-slate-600 dark:text-zinc-400">Copy account IDs from Users and separate them with commas or new lines. Share the code directly with those accounts.</span>
        </label>}
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={draft.enabled} onChange={(event) => update('enabled', event.target.checked)} />
        Enable discount code
      </label>
    </>
  );
}

function prepareSave(draft, record) {
  const selectedUsers = draft.audience === 'selected_users';
  const eligibleUserIds = selectedUsers ? draft.eligibleUserIds.trim().split(/[\s,]+/).map(readCommerceRecordId) : null;
  if (selectedUsers && (eligibleUserIds.includes(null) || eligibleUserIds.length > MAX_SELECTED_DISCOUNT_USERS)) {
    return { error: `Enter up to ${MAX_SELECTED_DISCOUNT_USERS} valid account IDs.` };
  }
  const startsAt = draft.startDate ? `${draft.startDate}T${draft.startTime}` : '';
  const expiresAt = draft.expiryDate ? `${draft.expiryDate}T${draft.expiryTime}` : '';
  const start = new Date(startsAt);
  const expiry = new Date(expiresAt);
  if ((startsAt && toDatetimeLocalValue(start) !== startsAt) || (expiresAt && toDatetimeLocalValue(expiry) !== expiresAt)) {
    return { error: 'Choose a valid time in your time zone for each selected date.' };
  }
  const fields = {
    discountType: draft.discountType,
    discountValue: draft.discountValue,
    maxUses: draft.maxUses === '' ? null : Number(draft.maxUses),
    maxUsesPerUser: draft.audience === 'new_users' ? 1 : draft.maxUsesPerUser === '' ? null : Number(draft.maxUsesPerUser),
    audience: draft.audience,
    newUserDays: draft.audience === 'new_users' ? Number(draft.newUserDays) : null,
    eligibleUserIds,
    startsAt: startsAt === toDatetimeLocalValue(record?.starts_at)
      ? record?.starts_at ?? null
      : startsAt ? start.toISOString() : null,
    expiresAt: expiresAt === toDatetimeLocalValue(record?.expires_at)
      ? record?.expires_at ?? null
      : expiresAt ? expiry.toISOString() : null,
    enabled: draft.enabled,
    ...(!record && { code: draft.code.trim() }),
  };
  if (fields.startsAt && fields.expiresAt && Date.parse(fields.startsAt) >= Date.parse(fields.expiresAt)) {
    return { error: 'Expiry must be later than the start date and time.' };
  }
  if (fields.enabled === Boolean(Number(record?.is_active))) return { fields };

  const action = fields.enabled ? (record ? 'Resume' : 'Activate') : 'Pause';
  return {
    fields,
    prompt: {
      title: `${action} discount code?`,
      description: fields.enabled
        ? `Eligible customers can redeem ${draft.code} within its expiry and usage limits.`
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
