import { useEffect, useState } from 'react';
import { formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { Link } from 'react-router-dom';
import {
  BarChart2,
  Calendar,
  ChevronRight,
  Clock,
  FileText,
  LayoutGrid,
  Mail,
  MessageCircle,
  Mic,
  PenLine,
  Sparkles,
  TrendingUp,
  Video,
} from 'lucide-react';
import { getStoredUser } from '../../../frontend/src/utils/auth';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import { DAY_MS } from '../../../backend/shared/referralRewards.js';
import { isDashboardSubscriptionActive } from '../../../backend/shared/dashboardSubscription.js';
import useStudentLiveData from '../analytics/useStudentLiveData';
import { readDashboardPayments, readDashboardSubscription } from '../home/dashboardHomeApi';
import { usePortal } from '../portalContext';
import PaymentReceiptModal, { formatReceiptAmount, formatReceiptDate } from './PaymentReceiptModal';
import {
  COUNTRY_DIAL_CODES,
  FREE_PLAN_FEATURES,
  PREMIUM_PLAN_FEATURES,
  PROFILE_USER_DEFAULTS,
} from './profileData';

const PROFILE_PREFS_KEY = 'ninetypte_student_profile_prefs';

const FEATURE_ICONS = {
  file: FileText,
  sparkles: Sparkles,
  chart: TrendingUp,
  grid: LayoutGrid,
  video: Video,
  doc: FileText,
  calendar: Calendar,
  layout: LayoutGrid,
  pen: PenLine,
  clock: Clock,
};

function loadSavedPrefs() {
  try {
    const user = getStoredUser();
    if (!user?.id) return {};
    const key = `${PROFILE_PREFS_KEY}:user:${user.id}`;
    const scoped = localStorage.getItem(key);
    const recovered = (user.learningHistory?.recoveredProfileIds ?? []).map(id => `${PROFILE_PREFS_KEY}:user:${id}`)
      .filter(storageKey => localStorage.getItem(storageKey) !== null);
    if (recovered.length) {
      const previous = Object.assign({}, ...[...recovered].reverse().map(storageKey => JSON.parse(localStorage.getItem(storageKey))));
      const merged = { ...previous, ...JSON.parse(scoped || '{}') };
      localStorage.setItem(key, JSON.stringify(merged));
      recovered.forEach(storageKey => localStorage.removeItem(storageKey));
      return merged;
    }
    if (scoped) return JSON.parse(scoped);
    if (user.profileRestarted) return {};
    const legacy = JSON.parse(localStorage.getItem(PROFILE_PREFS_KEY) || 'null');
    if (legacy?.email?.toLowerCase() !== user.email?.toLowerCase() || !legacy?.email) return {};
    localStorage.setItem(key, JSON.stringify(legacy));
    localStorage.removeItem(PROFILE_PREFS_KEY);
    return legacy;
  } catch {
    return {};
  }
}

function savePrefs(patch) {
  try {
    const user = getStoredUser();
    if (!user?.id) return;
    const next = { ...loadSavedPrefs(), ...patch };
    localStorage.setItem(`${PROFILE_PREFS_KEY}:user:${user.id}`, JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
}

function TogglePreferenceRow({ Icon, label, enabled, onToggle }) {
  return (
    <div className="rounded-xl border border-slate-200/90 px-4 sm:px-5 py-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 text-xs sm:text-[13.5px] font-medium text-slate-600">
        <Icon className="w-4 h-4 text-slate-500 shrink-0" />
        <span>{label}</span>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={label}
        onClick={onToggle}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
          enabled ? 'bg-[#0d5488]' : 'bg-slate-300'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
            enabled ? 'translate-x-4' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

function PlanComparisonCard({ title, badgeLabel, features, isActivePlan, ctaLabel }) {
  const { portalMode } = usePortal();
  const buyPath = portalMode === 'core' ? '/v1/core/buy-subscription' : '/v1/buy-subscription';

  return (
    <div
      className={`rounded-2xl p-5 flex flex-col justify-between space-y-5 ${
        isActivePlan
          ? 'border-2 border-[#d946ef] bg-[#fdf6fc]'
          : 'border border-slate-200/90 bg-white'
      }`}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3
            className={`text-sm font-extrabold uppercase tracking-wide ${
              isActivePlan ? 'text-[#a21caf]' : 'text-slate-700'
            }`}
          >
            {title}
          </h3>
          {badgeLabel && (
            <span className="rounded-full bg-[#a21caf] px-3 py-0.5 text-[11px] font-bold text-white">
              {badgeLabel}
            </span>
          )}
        </div>

        <ul className="space-y-3 text-xs text-slate-600">
          {features.map((feat) => {
            const Icon = FEATURE_ICONS[feat.icon] || FileText;
            return (
              <li key={feat.key} className="flex items-center gap-2.5">
                <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  {feat.label}
                  {feat.highlight && (
                    <strong className="text-[#c026d3] ml-1">{feat.highlight}</strong>
                  )}
                  {feat.boldValue && (
                    <strong className="text-slate-900 ml-1">{feat.boldValue}</strong>
                  )}
                  {feat.suffix}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {ctaLabel && (
        <div>
          <Link
            to={buyPath}
            className="inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#a21caf] to-[#c026d3] hover:from-[#86198f] hover:to-[#a21caf] px-7 py-2 text-xs font-bold text-white shadow-sm transition"
          >
            {ctaLabel}
          </Link>
        </div>
      )}
    </div>
  );
}

export function ProfileDetailsSection() {
  const user = getStoredUser() || {};
  const { data: membership, pending: planPending } = useStudentLiveData(readDashboardSubscription);
  const expiry = !membership?.staffAccess && isDashboardSubscriptionActive(membership?.subscription)
    ? new Date(membership.subscription.expiresAt).toLocaleDateString(undefined, { dateStyle: 'medium' }) : null;
  const saved = loadSavedPrefs();

  const [name, setName] = useState(saved.name ?? user.name ?? 'NinetyPTE Student');
  const [countryCode, setCountryCode] = useState(saved.countryCode || user.phoneCode || PROFILE_USER_DEFAULTS.countryCode);
  const [phone, setPhone] = useState(saved.phone ?? user.phone ?? '');
  const [email, setEmail] = useState(saved.email ?? user.email ?? 'student@ninetypte.com');
  const [address, setAddress] = useState(saved.address ?? PROFILE_USER_DEFAULTS.address);
  const [savedMessage, setSavedMessage] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    savePrefs({ name, countryCode, phone, email, address });
    setSavedMessage('Profile details updated successfully.');
    setTimeout(() => setSavedMessage(''), 3000);
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-7 shadow-2xs space-y-6">
      {/* Header Banner */}
      <div className="rounded-xl bg-gradient-to-r from-[#d2e7f7] to-[#e9f4fc] p-5 flex flex-wrap items-center gap-4">
        <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center text-xl font-extrabold shadow-sm border-2 border-white">
          {(name || 'N').charAt(0).toUpperCase()}
          <span className="absolute right-0 bottom-0 w-5 h-5 rounded-full bg-white text-[#0c4a7e] flex items-center justify-center shadow">
            <PenLine className="w-3 h-3" />
          </span>
        </div>

        <div className="leading-snug">
          <h2 className="text-base sm:text-lg font-extrabold text-[#0c4a7e]">{name || 'Student'}</h2>
          {user.accountNumber && <p className="mt-0.5 text-xs text-slate-600">Account {formatAccountNumber(user.accountNumber)}</p>}
          {planPending ? <Shimmer className="mt-1 h-3 w-28" /> : expiry && <p className="text-xs text-slate-500">Premium expires {expiry}</p>}
          {user.authProvider && <p className="text-xs text-slate-500">{({ local: 'Email sign-in', google: 'Google sign-in', both: 'Email and Google sign-in' })[user.authProvider]}</p>}
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative">
            <label htmlFor="profile-name" className="absolute -top-2 left-3 bg-white px-1 text-[11px] font-medium text-slate-500">
              Your Name
            </label>
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-[#00b4c6]"
            />
          </div>

          <div className="flex items-stretch gap-2.5">
            <div className="relative w-32 shrink-0">
              <label htmlFor="profile-country-code" className="absolute -top-2 left-3 bg-white px-1 text-[11px] font-medium text-slate-500">
                Your Number
              </label>
              <select
                id="profile-country-code"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="w-full h-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-[#00b4c6]"
              >
                {COUNTRY_DIAL_CODES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="tel"
              aria-label="Phone number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-[#00b4c6]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative">
            <label htmlFor="profile-email" className="absolute -top-2 left-3 bg-white px-1 text-[11px] font-medium text-slate-500">
              Email Address
            </label>
            <input
              id="profile-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm text-slate-500 focus:outline-none focus:border-[#00b4c6]"
            />
          </div>
        </div>

        <div className="relative">
          <label htmlFor="profile-address" className="absolute -top-2 left-3 bg-white px-1 text-[11px] font-medium text-slate-500">
            Address
          </label>
          <textarea
            id="profile-address"
            rows={3}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-[#00b4c6]"
          />
        </div>

        {savedMessage && (
          <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-700">
            {savedMessage}
          </p>
        )}

        <button
          type="submit"
          className="rounded-full bg-[#0d5488] hover:bg-[#093e66] px-8 py-2 text-xs sm:text-sm font-bold text-white transition cursor-pointer"
        >
          Update
        </button>
      </form>
    </section>
  );
}

export function ProfileNotificationSection() {
  const saved = loadSavedPrefs();
  const [whatsappEnabled, setWhatsappEnabled] = useState(saved.whatsappNotif ?? true);
  const [emailEnabled, setEmailEnabled] = useState(saved.emailNotif ?? true);

  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-7 shadow-2xs space-y-4">
      <h2 className="text-base font-extrabold text-slate-800">Notification</h2>
      <TogglePreferenceRow
        Icon={MessageCircle}
        label="WhatsApp Notification"
        enabled={whatsappEnabled}
        onToggle={() => {
          const next = !whatsappEnabled;
          setWhatsappEnabled(next);
          savePrefs({ whatsappNotif: next });
        }}
      />
      <TogglePreferenceRow
        Icon={Mail}
        label="Email Notification"
        enabled={emailEnabled}
        onToggle={() => {
          const next = !emailEnabled;
          setEmailEnabled(next);
          savePrefs({ emailNotif: next });
        }}
      />
    </section>
  );
}

export function ProfilePlanInfoSection() {
  const { data: membership, pending, error, refresh } = useStudentLiveData(readDashboardSubscription);
  const now = Date.now();
  const premium = isDashboardSubscriptionActive(membership?.subscription, now);
  const staff = membership?.staffAccess === true;
  const expiresAt = premium && !staff ? new Date(membership.subscription.expiresAt) : null;
  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-7 shadow-2xs space-y-5">
      <h2 className="text-base font-extrabold text-slate-800">Plan Information</h2>

      <div className="rounded-xl bg-gradient-to-r from-[#d2e7f7] to-[#e9f4fc] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium text-slate-600">Active Plan</p>
          <p className="text-sm sm:text-base font-extrabold text-[#0c4a7e]">
            {pending ? <Shimmer className="h-4 w-24" /> : membership ? (staff ? 'Staff' : premium ? 'Premium' : 'Free') : 'Unavailable'}
          </p>
        </div>

        {expiresAt && <div className="text-right">
          <p className="text-[11px] font-medium text-slate-600">
            Expires {expiresAt.toLocaleDateString(undefined, { dateStyle: 'medium' })}
          </p>
          <span className="mt-1 inline-block rounded-lg bg-white px-3 py-0.5 text-xs font-extrabold text-[#0c4a7e] shadow-2xs">
            {Math.ceil((expiresAt.getTime() - now) / DAY_MS)} days remaining
          </span>
        </div>}
      </div>

      {error && !membership && <button type="button" onClick={refresh} className="text-sm font-semibold underline">Retry loading plan</button>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <PlanComparisonCard
          title="PREMIUM"
          badgeLabel={premium || staff ? 'Active Plan' : undefined}
          features={PREMIUM_PLAN_FEATURES}
          isActivePlan={premium || staff}
          ctaLabel={staff ? undefined : premium ? 'Renew Now' : 'Explore Plans'}
        />
        <PlanComparisonCard
          title="FREE"
          features={FREE_PLAN_FEATURES}
          isActivePlan={Boolean(membership) && !premium && !staff}
        />
      </div>
    </section>
  );
}

export function ProfilePaymentHistorySection({ newOrderId }) {
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const { data: payments, pending, error, refresh } = useStudentLiveData(readDashboardPayments);
  useEffect(() => { if (newOrderId) refresh(); }, [newOrderId, refresh]);

  return (
    <>
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-7 shadow-2xs space-y-4">
        <h2 className="text-base font-extrabold text-slate-800">Recent payment orders</h2>

        <div className="space-y-3">
          {pending && <Shimmer className="h-14 w-full rounded-xl" />}
          {error && <p className="text-sm text-rose-700" role="alert">Could not load payment orders.{' '}
            <button type="button" className="font-semibold underline" onClick={refresh}>Retry</button></p>}
          {!pending && !error && !payments?.length && <p className="text-sm text-slate-600">No payment orders yet.</p>}
          {payments?.map((record) => (
            <button
              key={record.id}
              type="button"
              onClick={() => setSelectedReceipt(record)}
              className="w-full rounded-xl border border-slate-200/90 px-4 sm:px-5 py-4 hover:border-[#00b4c6] hover:bg-slate-50/50 transition flex flex-wrap items-center justify-between gap-4 text-left cursor-pointer"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#0c4a7e]">Order #{record.id}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{formatReceiptDate(record.paidAt ?? record.orderedAt)}</p>
                </div>
              </div>

              <div className="flex items-center gap-3 sm:gap-4 shrink-0 text-xs">
                <span className="text-slate-600">{record.planName}</span>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold capitalize text-slate-700">
                  {record.status}
                </span>
                <span className="font-extrabold text-[#0c4a7e]">{formatReceiptAmount(record)}</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>
          ))}
        </div>
      </section>

      <PaymentReceiptModal receipt={selectedReceipt} onClose={() => setSelectedReceipt(null)} />
    </>
  );
}

export function ProfileSettingsSection() {
  const saved = loadSavedPrefs();
  const [audioPrivacy, setAudioPrivacy] = useState(saved.audioPrivacy ?? false);
  const [displayDifficulty, setDisplayDifficulty] = useState(saved.displayDifficulty ?? true);

  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-7 shadow-2xs space-y-4">
      <h2 className="text-base font-extrabold text-slate-800">Settings</h2>
      <TogglePreferenceRow
        Icon={Mic}
        label="Audio Privacy Control"
        enabled={audioPrivacy}
        onToggle={() => {
          const next = !audioPrivacy;
          setAudioPrivacy(next);
          savePrefs({ audioPrivacy: next });
        }}
      />
      <TogglePreferenceRow
        Icon={BarChart2}
        label="Display Difficult Level (Practice Questions)"
        enabled={displayDifficulty}
        onToggle={() => {
          const next = !displayDifficulty;
          setDisplayDifficulty(next);
          savePrefs({ displayDifficulty: next });
        }}
      />
    </section>
  );
}
