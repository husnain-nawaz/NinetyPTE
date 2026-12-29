import { useEffect, useId, useRef, useState } from 'react';
import { formatAccountNumber } from '../../backend/shared/accountNumber.js';
import { CyanBarsLoader } from '../../PTEDashboard/shared/CyanBarsLoader';
import { Camera, CheckCircle2, Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
import { fetchApexPanelProfile, saveApexPanelProfile, updateApexPanelPassword } from '../../frontend/src/utils/auth';
import { DashboardAvatar } from './DashboardProfileCard';

const SIGN_IN_METHODS = { local: 'Email and password', google: 'Google', both: 'Email and Google' };
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const cardClass = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-zinc-800 dark:bg-zinc-900';
const inputClass = 'mt-1.5 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950';
const primaryButton = 'cursor-pointer rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-55 dark:bg-cyan-600 dark:hover:bg-cyan-700';
const secondaryButton = 'inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-55 dark:border-zinc-700 dark:hover:bg-zinc-800';
const mutedClass = 'text-slate-600 dark:text-zinc-400';

function dateLabel(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? dateFormat.format(time) : 'Unavailable';
}

function contactDetails({ user, address }) {
  return { name: user.name || '', phoneCode: user.phoneCode || '+92', phone: user.phone || '', address };
}

function Feedback({ result }) {
  if (!result) return null;
  return result.error ? (
    <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{result.error}</p>
  ) : (
    <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{result.message}</p>
  );
}

function PasswordInput({ label, name, autoComplete, minLength, hint, visible, onToggle }) {
  const inputId = useId();
  const Icon = visible ? EyeOff : Eye;
  const action = `${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`;

  return (
    <div>
      <label htmlFor={inputId} className="block text-sm font-medium">{label}</label>
      <div className="relative">
        <input
          id={inputId}
          className={`${inputClass} pr-12 [&::-ms-reveal]:hidden`}
          name={name}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          aria-describedby={hint ? `${inputId}-hint` : undefined}
          minLength={minLength}
          maxLength={256}
          spellCheck={false}
          autoCapitalize="none"
          required
        />
        <button
          type="button"
          aria-label={action}
          aria-controls={inputId}
          title={action}
          onClick={() => onToggle(name)}
          className={`absolute top-1.5 right-0 bottom-0 grid w-11 cursor-pointer place-items-center rounded-r-lg hover:bg-slate-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-60 dark:hover:bg-zinc-800 ${mutedClass}`}
        >
          <Icon aria-hidden="true" className="size-4" />
        </button>
      </div>
      {hint && <p id={`${inputId}-hint`} className={`mt-1.5 text-xs ${mutedClass}`}>{hint}</p>}
    </div>
  );
}

function PasswordForm({ canChangePassword, busy, changingPassword, onPendingChange }) {
  const [result, setResult] = useState(null);
  const [visiblePasswords, setVisiblePasswords] = useState({});

  function toggleVisibility(name) {
    setVisiblePasswords((previous) => ({ ...previous, [name]: !previous[name] }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const currentPassword = fields.get('currentPassword');
    const newPassword = fields.get('newPassword');
    if (newPassword !== fields.get('confirmPassword')) {
      setResult({ error: 'The new passwords do not match.' });
      return;
    }

    onPendingChange(true);
    setResult(null);
    try {
      const response = await updateApexPanelPassword(currentPassword, newPassword);
      if (!response.error) {
        form.reset();
        setVisiblePasswords({});
      }
      setResult(response);
    } finally {
      onPendingChange(false);
    }
  }

  if (!canChangePassword) {
    return <p className={`text-sm ${mutedClass}`}>Manage your password through your Google Account.</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <fieldset disabled={busy} className="space-y-4">
        <PasswordInput label="Current password" name="currentPassword" autoComplete="current-password" visible={visiblePasswords.currentPassword} onToggle={toggleVisibility} />
        <PasswordInput label="New password" name="newPassword" autoComplete="new-password" minLength={16} hint="Use at least 16 characters." visible={visiblePasswords.newPassword} onToggle={toggleVisibility} />
        <PasswordInput label="Confirm new password" name="confirmPassword" autoComplete="new-password" minLength={16} visible={visiblePasswords.confirmPassword} onToggle={toggleVisibility} />
      </fieldset>
      <Feedback result={result} />
      <button type="submit" disabled={busy} className={primaryButton}>{changingPassword ? 'Changing…' : 'Change password'}</button>
    </form>
  );
}

function ProfileDetails({ initialProfile }) {
  const [profile, setProfile] = useState(initialProfile);
  const [details, setDetails] = useState(() => contactDetails(initialProfile));
  const [photoData, setPhotoData] = useState(undefined);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [result, setResult] = useState(null);
  const fileInput = useRef(null);
  const { user } = profile;
  const busy = saving || changingPassword;
  const dirty = photoData !== undefined || Object.entries(contactDetails(profile)).some(([field, value]) => details[field] !== value);

  function editField(event) {
    const { name, value } = event.target;
    setDetails((previous) => ({ ...previous, [name]: value }));
    setResult(null);
  }

  function selectPhoto(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    setResult(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setResult({ error: 'Choose a JPEG, PNG, or WebP image up to 2 MB.' });
      return;
    }

    setReadingPhoto(true);
    const reader = new FileReader();
    reader.onload = () => setPhotoData(reader.result);
    reader.onerror = () => setResult({ error: 'The photo could not be read.' });
    reader.onloadend = () => setReadingPhoto(false);
    reader.readAsDataURL(file);
  }

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setResult(null);
    try {
      const response = await saveApexPanelProfile({ ...details, photoData });
      if (response.profile) {
        setProfile(response.profile);
        setDetails(contactDetails(response.profile));
        setPhotoData(undefined);
      }
      setResult(response);
    } finally {
      setSaving(false);
    }
  }

  const preview = photoData === undefined ? user.avatarUrl : photoData;

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,0.72fr)] xl:grid-rows-[auto_1fr]">
      <section className={`${cardClass} xl:col-start-2 xl:row-start-1`} aria-labelledby="admin-security-heading">
        <h2 id="admin-security-heading" className="mb-4 flex items-center gap-2 text-base font-bold">
          <KeyRound aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-400" /> Password and security
        </h2>
        <PasswordForm canChangePassword={profile.canChangePassword} busy={busy} changingPassword={changingPassword} onPendingChange={setChangingPassword} />
      </section>

      <section className={`${cardClass} overflow-hidden xl:col-start-1 xl:row-span-2 xl:row-start-1`} aria-labelledby="admin-contact-heading">
        <div className="-mx-5 -mt-5 mb-6 flex items-center gap-4 border-b border-cyan-100 bg-linear-to-r from-cyan-50 to-slate-50 p-5 sm:-mx-6 sm:-mt-6 sm:p-6 dark:border-zinc-800 dark:from-cyan-950/50 dark:to-zinc-900">
          <DashboardAvatar user={{ ...user, avatarUrl: preview }} className="size-16 text-xl ring-2 ring-white dark:ring-cyan-700/40" />
          <div className="min-w-0">
            <h2 className="text-lg font-bold [overflow-wrap:anywhere]">{user.name}</h2>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-800 dark:text-cyan-200">
              <ShieldCheck aria-hidden="true" className="size-4" /> Administrator
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-5">
          <h3 id="admin-contact-heading" className="text-base font-bold">Profile details</h3>
          <fieldset disabled={busy} className="space-y-4">
            <div>
              <span className="block text-sm font-medium">Profile photo</span>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={selectPhoto} hidden />
                <button type="button" onClick={() => fileInput.current?.click()} disabled={readingPhoto} className={secondaryButton}>
                  <Camera aria-hidden="true" className="size-4" /> Upload photo
                </button>
                {(photoData || (photoData !== null && profile.hasCustomPhoto)) && (
                  <button type="button" disabled={readingPhoto} className={secondaryButton} onClick={() => {
                    setPhotoData(photoData ? undefined : null);
                    setResult(null);
                  }}>
                    {photoData ? 'Undo selection' : 'Remove photo'}
                  </button>
                )}
              </div>
              <p className={`mt-1.5 text-xs ${mutedClass}`}>JPEG, PNG, or WebP up to 2 MB.</p>
            </div>

            <label className="block text-sm font-medium">
              Full name
              <input className={inputClass} name="name" autoComplete="name" value={details.name} onChange={editField} minLength={2} maxLength={120} required />
            </label>
            <div className="grid grid-cols-[minmax(6rem,0.55fr)_minmax(0,1fr)] gap-3">
              <label className="block text-sm font-medium">
                Dialing code
                <input className={inputClass} name="phoneCode" type="tel" autoComplete="tel-country-code" pattern="\+[0-9]{1,4}" maxLength={5} value={details.phoneCode} onChange={editField} required />
              </label>
              <label className="block text-sm font-medium">
                Phone number
                <input className={inputClass} name="phone" type="tel" autoComplete="tel-national" maxLength={40} value={details.phone} onChange={editField} />
              </label>
            </div>
            <label className="block text-sm font-medium">
              Address
              <textarea className={inputClass} name="address" autoComplete="street-address" rows={3} maxLength={500} value={details.address} onChange={editField} />
            </label>
          </fieldset>

          <Feedback result={result} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!dirty || busy || readingPhoto} className={primaryButton}>{saving ? 'Saving…' : 'Save changes'}</button>
            {dirty && <button type="button" disabled={busy || readingPhoto} className={secondaryButton} onClick={() => {
              setDetails(contactDetails(profile));
              setPhotoData(undefined);
              setResult(null);
            }}>Discard changes</button>}
          </div>
        </form>
      </section>

      <section className={`${cardClass} xl:col-start-2 xl:row-start-2`} aria-labelledby="admin-account-heading">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="admin-account-heading" className="flex items-center gap-2 text-base font-bold">
            <LockKeyhole aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-400" /> Account information
          </h2>
          <span className={`text-xs ${mutedClass}`}>Read-only</span>
        </div>
        <dl className="grid grid-cols-2 gap-4 text-sm xl:grid-cols-1">
          <div className="col-span-2 min-w-0 xl:col-span-1">
            <dt className={`text-xs ${mutedClass}`}>Sign-in email</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
              <span className="min-w-0 [overflow-wrap:anywhere]">{user.email}</span>
              {user.emailVerified && <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300"><CheckCircle2 aria-hidden="true" className="size-3.5" /> Verified</span>}
            </dd>
          </div>
          {[
            ['Account number', formatAccountNumber(user.accountNumber) || '—'],
            ['Sign-in method', SIGN_IN_METHODS[user.authProvider] || 'Unavailable'],
            ['Last sign-in', dateLabel(user.lastLoginAt)],
            ['Member since', dateLabel(user.createdAt)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className={`text-xs ${mutedClass}`}>{label}</dt>
              <dd className="mt-1 font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

export default function ApexPanelProfile() {
  const [loading, setLoading] = useState({});
  const [attempt, setAttempt] = useState(0);
  const headingRef = useRef(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchApexPanelProfile(controller.signal).then((result) => {
      if (!controller.signal.aborted) setLoading(result);
    });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="space-y-5">
      <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold tracking-tight">My profile</h1>
      {loading.profile ? <ProfileDetails initialProfile={loading.profile} /> : (
        <div className={`${cardClass} space-y-3`}>
          {loading.error ? (
            <>
              <Feedback result={loading} />
              <button type="button" className={secondaryButton} onClick={() => {
                setLoading({});
                setAttempt((previous) => previous + 1);
              }}>Try again</button>
            </>
          ) : <CyanBarsLoader label="Loading your profile" />}
        </div>
      )}
    </div>
  );
}
