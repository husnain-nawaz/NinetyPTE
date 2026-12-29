import { MAX_COMMERCE_INTEGER } from '../../../backend/shared/commerceRecords';
import { accountKeyFromNumber, formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { DEFAULT_NEW_USER_DAYS, DISCOUNT_AUDIENCES, MAX_NEW_USER_DAYS, MAX_SELECTED_DISCOUNT_USERS } from '../../../backend/shared/discountAudience';
import { toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets';
import AdminDateRangeField from '../AdminDateRangeField';
import AdminTimeField from '../AdminTimeField';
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
    eligibleAccountNumbers: record?.eligibleAccountNumbers?.map(formatAccountNumber).join(', ') ?? '',
    startDate: startsAt.slice(0, 10),
    startTime: startsAt.slice(11, 16),
    expiryDate: expiresAt.slice(0, 10),
    expiryTime: expiresAt.slice(11, 16),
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
              {draft.startDate && <AdminTimeField label="Start time" value={draft.startTime} onChange={(value) => update('startTime', value)} />}
              {draft.expiryDate && <AdminTimeField label="Expiry time" value={draft.expiryTime} onChange={(value) => update('expiryTime', value)} />}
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
          Eligible account numbers
          <textarea className={fieldClass} required rows={3} maxLength={MAX_SELECTED_DISCOUNT_USERS * 16} value={draft.eligibleAccountNumbers} onChange={(event) => update('eligibleAccountNumbers', event.target.value)} />
          <span className="text-xs font-normal text-slate-600 dark:text-zinc-400">Copy account numbers from Users and separate them with commas or new lines. Share the code directly with those accounts.</span>
        </label>}
      </div>
      {!record && <p className="text-xs text-slate-600 dark:text-zinc-400">Save this code as a draft, then activate it from its details.</p>}
    </>
  );
}

function prepareSave(draft, record) {
  const selectedUsers = draft.audience === 'selected_users';
  const eligibleAccountNumbers = selectedUsers ? draft.eligibleAccountNumbers.trim().split(/[\s,]+/) : null;
  if (selectedUsers && (eligibleAccountNumbers.some(number => !accountKeyFromNumber(number)) || eligibleAccountNumbers.length > MAX_SELECTED_DISCOUNT_USERS)) {
    return { error: `Enter up to ${MAX_SELECTED_DISCOUNT_USERS} valid account numbers.` };
  }
  if ((draft.startDate && !draft.startTime) || (draft.expiryDate && !draft.expiryTime)) {
    return { error: 'Choose a time for each selected date.' };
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
    eligibleAccountNumbers,
    startsAt: startsAt === toDatetimeLocalValue(record?.starts_at)
      ? record?.starts_at ?? null
      : startsAt ? start.toISOString() : null,
    expiresAt: expiresAt === toDatetimeLocalValue(record?.expires_at)
      ? record?.expires_at ?? null
      : expiresAt ? expiry.toISOString() : null,
    ...(!record && { code: draft.code.trim() }),
  };
  if (fields.startsAt && fields.expiresAt && Date.parse(fields.startsAt) >= Date.parse(fields.expiresAt)) {
    return { error: 'Expiry must be later than the start date and time.' };
  }
  return { fields };
}

export default function DiscountEditor({ record, onSave, onClose }) {
  return (
    <CommerceRecordEditor
      record={record}
      onSave={onSave}
      onClose={onClose}
      title={record ? 'Edit Discount Code' : 'Create Discount Code'}
      saveLabel={record ? 'Save Changes' : 'Save Draft'}
      initialDraft={initialDraft}
      prepareSave={prepareSave}
      Fields={DiscountFields}
    />
  );
}
