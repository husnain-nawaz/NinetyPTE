import { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronUp,
  Eye,
  Globe,
  Image as ImageIcon,
  Layers,
  MapPin,
  Palette,
  Save,
  Sparkles,
  Timer,
  Upload,
} from 'lucide-react';
import {
  COMMON_PROMO_ROUTES,
  createPromoObject,
  DashboardPromoBanner,
  FloatingPromoCard,
  PopupPromoModal,
  PROMO_CATEGORIES,
  PROMO_COUNTRIES,
  PROMO_GRADIENT_PRESETS,
  PROMO_STARTER_TEMPLATES,
  PROMO_WEEKDAYS,
  PromoRemainingClockBadge,
  RightRailPromoCard,
  WORLD_FESTIVAL_TEMPLATES,
} from '../../../frontend/src/promotions';
import { uploadLibraryFile } from '../../services/superAdminApi';
import { notify } from '../../../frontend/src/notifications';
import PromoImageModal from './PromoImageModal';

const PLACEMENT_OPTIONS = [
  { id: 'dashboard-banner', label: 'Dashboard Offer Banner', desc: 'Wide banner card inside Dashboard' },
  { id: 'popup-modal', label: 'Center Popup Modal', desc: 'Overlay popup across site or pages' },
  { id: 'floating-card', label: 'Floating Corner Popup', desc: 'Small popup in bottom corner' },
  { id: 'right-rail-card', label: 'Right Sidebar Card', desc: 'Compact card in right rail' },
];

const SCOPE_OPTIONS = [
  { id: 'all', label: 'Anywhere (All Website Pages)' },
  { id: 'dashboard', label: 'Student Dashboard Home' },
  { id: 'landing', label: 'Marketing / Landing Pages' },
  { id: 'practice', label: 'Practice & Mock Test Pages' },
  { id: 'custom', label: 'Specific Website Page(s)' },
];

const IMAGE_MODES = [
  { id: 'gift-art', label: 'Gift Box Art (Built-in)' },
  { id: 'side-image', label: 'Embedded Side Image' },
  { id: 'top-cover', label: 'Top Cover Image (Popups)' },
  { id: 'full-banner-image', label: 'Full Image Poster Banner' },
  { id: 'none', label: 'Text Only (No Image)' },
];

const COLOR_FIELDS = [
  { key: 'bgFrom', label: 'Bg Start', fallback: '#04234d' },
  { key: 'bgVia', label: 'Bg Mid', fallback: '#063d6e' },
  { key: 'bgTo', label: 'Bg End', fallback: '#0b6880' },
  { key: 'highlightColor', label: 'Offer Text', fallback: '#d946ef' },
  { key: 'eyebrowColor', label: 'Badge Text', fallback: '#22d3ee' },
  { key: 'ctaBgColor', label: 'Button Color', fallback: '#d946ef', optional: true },
];

function toDatetimeLocalValue(isoString) {
  if (!isoString) return '';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

/**
 * Clean guided studio for creating/editing promotions with world festival presets,
 * manual banner colors, per-country targeting, image embeds, live preview, and Cancel.
 */
export default function PromoEditorView({
  initialPromo,
  isNew,
  darkMode,
  saving,
  onSave,
  onCancel,
}) {
  const [draft, setDraft] = useState(() => createPromoObject(initialPromo || {}));
  const [starterTab, setStarterTab] = useState('festivals'); // 'festivals' | 'general'
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customPathInput, setCustomPathInput] = useState('');
  const [customCountryInput, setCustomCountryInput] = useState('');
  const [modalPreviewOpen, setModalPreviewOpen] = useState(false);
  const [floatingPreviewOpen, setFloatingPreviewOpen] = useState(false);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [durationParts, setDurationParts] = useState(() => {
    if (initialPromo?.countdownEndsAt) {
      const diff = Math.max(0, Math.floor((new Date(initialPromo.countdownEndsAt).getTime() - Date.now()) / 1000));
      return {
        d: Math.floor(diff / 86400),
        h: Math.floor((diff % 86400) / 3600),
        m: Math.floor((diff % 3600) / 60),
        s: diff % 60,
      };
    }
    return { d: 0, h: Number(initialPromo?.rollingHours ?? 6), m: 0, s: 0 };
  });

  const applyDurationTimer = (nextParts) => {
    setDurationParts(nextParts);
    const totalMs =
      ((Number(nextParts.d) || 0) * 86400 +
        (Number(nextParts.h) || 0) * 3600 +
        (Number(nextParts.m) || 0) * 60 +
        (Number(nextParts.s) || 0)) *
      1000;
    updateDraft({
      showCountdown: true,
      countdownEndsAt: totalMs > 0 ? new Date(Date.now() + totalMs).toISOString() : '',
    });
  };

  const cardClass = darkMode
    ? 'rounded-2xl border border-zinc-800 bg-[#14171c] p-5'
    : 'rounded-2xl border border-slate-200 bg-white p-5';

  const inputClass = `w-full rounded-xl border px-3 py-2 text-xs font-medium ${
    darkMode
      ? 'border-zinc-700 bg-[#181c23] text-white placeholder:text-zinc-500'
      : 'border-slate-200 bg-slate-50/70 text-slate-900 placeholder:text-slate-400'
  }`;

  const updateDraft = (patch) => setDraft((prev) => ({ ...prev, ...patch }));

  const applyStarterPreset = (tpl) => {
    setDraft(createPromoObject({ ...tpl.promo, id: draft.id }));
  };

  const toggleCountryCode = (code) => {
    const clean = String(code || '').trim().toUpperCase();
    const list = draft.targetCountries || [];
    updateDraft({
      targetCountries: list.includes(clean)
        ? list.filter((c) => c !== clean)
        : [...list, clean],
    });
  };

  const addCustomCountryCode = () => {
    const clean = customCountryInput.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(clean)) return;
    if (!(draft.targetCountries || []).includes(clean)) {
      updateDraft({ targetCountries: [...(draft.targetCountries || []), clean] });
    }
    setCustomCountryInput('');
  };

  const toggleWeekday = (day) => {
    const current = draft.scheduleDays || [];
    updateDraft({
      scheduleDays: current.includes(day)
        ? current.filter((d) => d !== day)
        : [...current, day],
    });
  };

  const toggleTargetPath = (path) => {
    const current = draft.targetPaths || [];
    updateDraft({
      targetPaths: current.includes(path)
        ? current.filter((p) => p !== path)
        : [...current, path],
    });
  };

  const addCustomPath = () => {
    const cleaned = customPathInput.trim();
    if (!cleaned) return;
    const normalized = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
    if (!(draft.targetPaths || []).includes(normalized)) {
      updateDraft({ targetPaths: [...(draft.targetPaths || []), normalized] });
    }
    setCustomPathInput('');
  };

  const handleUploadImage = async (file) => {
    if (!file) return;
    setErrorMsg('');
    setUploadingImage(true);
    try {
      const uploaded = await uploadLibraryFile(file, { purpose: 'image' });
      if (uploaded?.fileUrl) {
        updateDraft({
          imageUrl: uploaded.fileUrl,
          imageMode: draft.imageMode === 'none' || draft.imageMode === 'gift-art' ? 'side-image' : draft.imageMode,
        });
        notify.created('Uploaded promotional image to Media Library.', { recordAdmin: true, section: 'Promotions' });
      }
    } catch (err) {
      setErrorMsg(err.message || 'Image upload failed.');
      notify.error(err.message || 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const templateChoices = starterTab === 'festivals' ? WORLD_FESTIVAL_TEMPLATES : PROMO_STARTER_TEMPLATES;

  return (
    <div className="space-y-5">
      {/* Top Action Bar with Cancel */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
              darkMode
                ? 'border-zinc-700 bg-[#14171c] text-zinc-200 hover:border-cyan-400'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Cancel</span>
          </button>
          <div>
            <h2 className={`text-lg font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              {isNew ? 'Create New Promotion' : `Edit: ${draft.name}`}
            </h2>
            <p className={`text-[11px] ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
              Pick a world festival or start custom, customize colors manually, and preview before saving.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setModalPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Popup</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(createPromoObject({ ...draft, updatedAt: new Date().toISOString() }))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : isNew ? 'Save & Publish' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-500">
          {errorMsg}
        </div>
      )}

      {/* Ready World Festivals + General Offers Picker (on New Promotion) */}
      {isNew && (
        <div className={cardClass}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div>
              <p className={`text-xs font-extrabold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                1. Ready-Made World Festivals &amp; Campaign Starters
              </p>
              <p className={`text-[11px] ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                Click any festival to pre-fill colors, copy &amp; countries — or start blank for any local event.
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setStarterTab('festivals')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  starterTab === 'festivals'
                    ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                    : darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 text-slate-600'
                }`}
              >
                World Festivals ({WORLD_FESTIVAL_TEMPLATES.length})
              </button>
              <button
                type="button"
                onClick={() => setStarterTab('general')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  starterTab === 'general'
                    ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                    : darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 text-slate-600'
                }`}
              >
                Offers &amp; Blank Custom ({PROMO_STARTER_TEMPLATES.length})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {templateChoices.map((tpl) => {
              const selected = draft.name === tpl.promo.name;
              return (
                <button
                  key={tpl.templateId}
                  type="button"
                  onClick={() => applyStarterPreset(tpl)}
                  className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                    selected
                      ? 'border-cyan-500 bg-cyan-500/10'
                      : darkMode
                        ? 'border-zinc-800 bg-[#181c23] hover:border-cyan-500/50'
                        : 'border-slate-200 bg-slate-50/70 hover:border-cyan-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-extrabold truncate">
                      <span
                        className="h-3 w-3 rounded-full shrink-0 border border-white/30"
                        style={{
                          background: `linear-gradient(135deg, ${tpl.promo.bgFrom}, ${tpl.promo.bgTo})`,
                        }}
                      />
                      <span className="truncate">{tpl.templateTitle}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-500 text-[10px] font-bold shrink-0">
                      {tpl.badge}
                    </span>
                  </div>
                  <p className={`text-[11px] mt-1 line-clamp-2 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                    {tpl.templateSubtitle}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Preview Strip */}
      <div className={cardClass}>
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
            <Eye className="w-4 h-4 text-cyan-500" />
            <span>Live Preview</span>
          </span>
          <button
            type="button"
            onClick={() => setFloatingPreviewOpen((prev) => !prev)}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
              darkMode ? 'border-zinc-700 text-zinc-200' : 'border-slate-200 text-slate-700'
            }`}
          >
            {floatingPreviewOpen ? 'Hide Corner Preview' : 'Preview Corner Toast'}
          </button>
        </div>
        <div className={`rounded-2xl border p-3.5 ${darkMode ? 'border-zinc-800 bg-[#0b0e14]' : 'border-slate-200 bg-slate-100/70'}`}>
          {draft.placement === 'right-rail-card' ? (
            <div className="max-w-sm mx-auto">
              <RightRailPromoCard promo={draft} isPreview />
            </div>
          ) : (
            <DashboardPromoBanner promo={draft} isPreview />
          )}
        </div>
      </div>

      {/* Simple Core Fields + Direct Banner Color Controls */}
      <div className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            Promotion Details, Country &amp; Colors
          </h3>
          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(draft.enabled)}
              onChange={(e) => updateDraft({ enabled: e.target.checked })}
              className="h-4 w-4 accent-cyan-500"
            />
            <span>Enabled (Live)</span>
          </label>
        </div>

        {/* Display Modal Type */}
        <div className="mb-4">
          <span className="text-[11px] font-bold inline-flex items-center gap-1.5 mb-2">
            <Layers className="w-3.5 h-3.5 text-cyan-500" />
            <span>Modal / Display Type</span>
          </span>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {PLACEMENT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateDraft({ placement: opt.id })}
                className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                  draft.placement === opt.id
                    ? 'border-cyan-500 bg-cyan-500/10'
                    : darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <p className={`text-xs font-extrabold ${draft.placement === opt.id ? 'text-cyan-500' : ''}`}>
                  {opt.label}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">{opt.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Name, Category, Local/Custom Festival Label, Country Scope */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <label className="space-y-1">
            <span className="text-[11px] font-bold">Campaign Name</span>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => updateDraft({ name: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-bold">Promotion Category</span>
            <select
              value={draft.campaignCategory || 'limited-offer'}
              onChange={(e) => updateDraft({ campaignCategory: e.target.value })}
              className={inputClass}
            >
              {PROMO_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-bold">Festival / Local Event Label</span>
            <input
              type="text"
              value={draft.festivalName || ''}
              placeholder="e.g. Christmas, Pongal, Songkran"
              onChange={(e) => updateDraft({ festivalName: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-bold">Country Scope</span>
            <select
              value={draft.countryScope || 'all'}
              onChange={(e) => updateDraft({ countryScope: e.target.value })}
              className={inputClass}
            >
              <option value="all">All Countries (Global)</option>
              <option value="specific">Specific Countries Only</option>
            </select>
          </label>
        </div>

        {/* Country Picker */}
        {draft.countryScope === 'specific' && (
          <div className={`rounded-xl border p-3.5 mb-4 space-y-2.5 ${
            darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/70'
          }`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-cyan-500" />
                <span>Select Target Countries</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => updateDraft({ targetCountries: ['IN', 'NP', 'SG', 'MY'] })}
                  className="px-2 py-1 rounded-lg bg-amber-500/15 text-amber-500 text-[10px] font-bold cursor-pointer"
                >
                  Diwali (IN, NP, SG, MY)
                </button>
                <button
                  type="button"
                  onClick={() => updateDraft({ targetCountries: ['PK', 'AE', 'SA', 'BD', 'MY'] })}
                  className="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 text-[10px] font-bold cursor-pointer"
                >
                  Eid (PK, AE, SA, BD)
                </button>
                <button
                  type="button"
                  onClick={() => updateDraft({ targetCountries: ['AU', 'GB', 'US', 'CA', 'NZ', 'IE'] })}
                  className="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-500 text-[10px] font-bold cursor-pointer"
                >
                  Christmas / Western
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PROMO_COUNTRIES.map((country) => {
                const selected = (draft.targetCountries || []).includes(country.code);
                return (
                  <button
                    key={country.code}
                    type="button"
                    onClick={() => toggleCountryCode(country.code)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      selected
                        ? 'border-cyan-500 bg-cyan-500 text-white'
                        : darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {country.code} · {country.name}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2 max-w-xs">
              <input
                type="text"
                maxLength={2}
                value={customCountryInput}
                onChange={(e) => setCustomCountryInput(e.target.value.toUpperCase())}
                placeholder="Any 2-letter code (e.g. BR)"
                className={inputClass}
              />
              <button
                type="button"
                onClick={addCustomCountryCode}
                className="px-3 py-1.5 rounded-xl bg-cyan-500 text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>
        )}

        {/* Headline & Copy */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <label className="space-y-1">
            <span className="text-[11px] font-bold">Eyebrow Badge</span>
            <input
              type="text"
              value={draft.eyebrow}
              onChange={(e) => updateDraft({ eyebrow: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-bold">Headline Start</span>
            <input
              type="text"
              value={draft.headlinePrefix}
              onChange={(e) => updateDraft({ headlinePrefix: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-bold">Highlight Offer</span>
            <input
              type="text"
              value={draft.headlineHighlight}
              onChange={(e) => updateDraft({ headlineHighlight: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-bold">Headline End</span>
            <input
              type="text"
              value={draft.headlineSuffix}
              onChange={(e) => updateDraft({ headlineSuffix: e.target.value })}
              className={inputClass}
            />
          </label>
        </div>

        <div className={`grid grid-cols-1 ${draft.placement === 'dashboard-banner' && draft.imageMode !== 'full-banner-image' ? '' : 'sm:grid-cols-2'} gap-3 mb-4`}>
          {(draft.placement !== 'dashboard-banner' || draft.imageMode === 'full-banner-image') && (
            <label className="space-y-1">
              <span className="text-[11px] font-bold">Button Label</span>
              <input
                type="text"
                value={draft.ctaLabel}
                onChange={(e) => updateDraft({ ctaLabel: e.target.value })}
                className={inputClass}
              />
            </label>
          )}
          <label className="space-y-1">
            <span className="text-[11px] font-bold">
              {draft.placement === 'dashboard-banner' ? 'Banner Click Link URL (whole banner clicks to this page)' : 'Link URL'}
            </span>
            <input
              type="text"
              value={draft.ctaUrl}
              onChange={(e) => updateDraft({ ctaUrl: e.target.value })}
              className={inputClass}
            />
          </label>
        </div>

        {/* Direct Promotional Timer & Live Remaining Clock */}
        <div className={`rounded-xl border p-3.5 mb-4 space-y-3 ${
          darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/70'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-cyan-500" />
                <span>Promotional Timer (Set Per Promotion)</span>
              </span>
              <PromoRemainingClockBadge promo={draft} darkMode={darkMode} />
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.showCountdown)}
                onChange={(e) => updateDraft({ showCountdown: e.target.checked })}
                className="h-3.5 w-3.5 accent-cyan-500"
              />
              <span>Show Countdown Clock</span>
            </label>
          </div>

          {draft.showCountdown && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-500 dark:text-zinc-400 mr-1">Quick Duration:</span>
                {[
                  { label: '6 Hours', d: 0, h: 6, m: 0, s: 0 },
                  { label: '12 Hours', d: 0, h: 12, m: 0, s: 0 },
                  { label: '24 Hours', d: 1, h: 0, m: 0, s: 0 },
                  { label: '3 Days', d: 3, h: 0, m: 0, s: 0 },
                  { label: '7 Days', d: 7, h: 0, m: 0, s: 0 },
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => applyDurationTimer({ d: q.d, h: q.h, m: q.m, s: q.s })}
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                      darkMode ? 'border-zinc-700 text-zinc-200 hover:border-cyan-400' : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-400'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
                {[
                  { key: 'd', label: 'Days', max: 365 },
                  { key: 'h', label: 'Hours', max: 23 },
                  { key: 'm', label: 'Min', max: 59 },
                  { key: 's', label: 'Sec', max: 59 },
                ].map(({ key, label, max }) => (
                  <label key={key} className="space-y-1">
                    <span className="text-[10px] font-bold">{label}</span>
                    <input
                      type="number"
                      min={0}
                      max={max}
                      value={durationParts[key]}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(max, Number(e.target.value) || 0));
                        applyDurationTimer({ ...durationParts, [key]: val });
                      }}
                      className={inputClass}
                    />
                  </label>
                ))}
                <label className="space-y-1 col-span-2">
                  <span className="text-[10px] font-bold">Or Exact End Date / Time</span>
                  <input
                    type="datetime-local"
                    value={toDatetimeLocalValue(draft.countdownEndsAt)}
                    onChange={(e) => {
                      const iso = e.target.value ? new Date(e.target.value).toISOString() : '';
                      updateDraft({ countdownEndsAt: iso });
                    }}
                    className={inputClass}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[10px] font-bold">Clock Heading</span>
                  <input
                    type="text"
                    value={draft.countdownLabel}
                    onChange={(e) => updateDraft({ countdownLabel: e.target.value })}
                    placeholder="OFFER ENDS IN"
                    className={inputClass}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold">Evergreen Rolling Hours (used only if End Date is cleared)</span>
                  <input
                    type="number"
                    min={0}
                    max={720}
                    value={draft.rollingHours}
                    onChange={(e) =>
                      updateDraft({
                        rollingHours: Number(e.target.value) || 0,
                        countdownEndsAt: '',
                      })
                    }
                    className={inputClass}
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Manual Banner & Modal Color Pickers (Directly Accessible!) */}
        <div className={`rounded-xl border p-3.5 mb-4 space-y-3 ${
          darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/70'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-cyan-500" />
              <span>Banner &amp; Modal Colors (Manual Customize or Preset)</span>
            </span>
            {draft.ctaBgColor && (
              <button
                type="button"
                onClick={() => updateDraft({ ctaBgColor: '' })}
                className="text-[11px] font-bold text-cyan-500 hover:underline cursor-pointer"
              >
                Reset Button to Glass
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PROMO_GRADIENT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  updateDraft({
                    gradientPreset: preset.id,
                    bgFrom: preset.bgFrom,
                    bgVia: preset.bgVia,
                    bgTo: preset.bgTo,
                    eyebrowColor: preset.eyebrowColor,
                    highlightColor: preset.highlightColor,
                    ctaBgColor: preset.ctaBgColor || '',
                  })
                }
                style={{ background: `linear-gradient(90deg, ${preset.bgFrom}, ${preset.bgTo})` }}
                className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold text-white cursor-pointer ${
                  draft.gradientPreset === preset.id ? 'ring-2 ring-cyan-400 border-white' : 'border-white/20 opacity-90 hover:opacity-100'
                }`}
              >
                {preset.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {COLOR_FIELDS.map(({ key, label, fallback, optional }) => {
              const currentHex = draft[key] || fallback;
              return (
                <div
                  key={key}
                  className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 ${
                    darkMode ? 'border-zinc-700 bg-[#14171c]' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold truncate">{label}</p>
                    <input
                      type="text"
                      value={draft[key] || (optional ? '' : fallback)}
                      placeholder={optional ? 'Auto' : fallback}
                      onChange={(e) => updateDraft({ [key]: e.target.value, gradientPreset: 'custom' })}
                      className="w-16 bg-transparent text-[10px] font-mono uppercase focus:outline-none text-slate-500 dark:text-zinc-300"
                    />
                  </div>
                  <input
                    type="color"
                    value={/^#[0-9a-f]{6}$/i.test(currentHex) ? currentHex : fallback}
                    onChange={(e) => updateDraft({ [key]: e.target.value, gradientPreset: 'custom' })}
                    aria-label={`${label} color`}
                    className="h-7 w-7 shrink-0 cursor-pointer rounded border border-slate-300/60 bg-transparent p-0"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Simple Image Embed Row */}
        <div className={`rounded-xl border p-3.5 space-y-2.5 ${
          darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/70'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-cyan-500" />
              <span>Image Embed</span>
            </span>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-600 text-white text-[11px] font-bold cursor-pointer">
                <Upload className="w-3 h-3" />
                <span>{uploadingImage ? 'Uploading...' : 'Upload Image'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={uploadingImage}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    handleUploadImage(file);
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => setMediaModalOpen(true)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                  darkMode ? 'border-zinc-700 text-zinc-200' : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Media Library
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={draft.imageMode}
              onChange={(e) => updateDraft({ imageMode: e.target.value })}
              aria-label="Image layout mode"
              className={inputClass}
            >
              {IMAGE_MODES.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
            <input
              type="text"
              value={draft.imageUrl}
              placeholder="Paste image URL or upload above"
              onChange={(e) => updateDraft({ imageUrl: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Collapsible Advanced Features */}
      <div className={cardClass}>
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          aria-expanded={showAdvanced}
          className="flex w-full items-center justify-between text-left cursor-pointer"
        >
          <div>
            <p className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              Advanced Features (Website Pages, Friday/Timed Schedule &amp; Description)
            </p>
            <p className={`text-[11px] ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
              Configure specific website pages, Friday/weekday schedules, active dates, feature pills, and popup timing.
            </p>
          </div>
          {showAdvanced ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
        </button>

        {showAdvanced && (
          <div className="mt-5 pt-5 border-t border-slate-200 dark:border-zinc-800 space-y-5">
            {/* Description & Pills */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-bold">Subtitle / Description</span>
                <input
                  type="text"
                  value={draft.description}
                  onChange={(e) => updateDraft({ description: e.target.value })}
                  className={inputClass}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold">Feature Pills (Comma-separated)</span>
                <input
                  type="text"
                  value={(draft.features || []).join(', ')}
                  onChange={(e) =>
                    updateDraft({
                      features: e.target.value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6),
                    })
                  }
                  className={inputClass}
                />
              </label>
            </div>

            {/* Schedule: Weekdays & Date Window */}
            <div className={`rounded-xl border p-3.5 space-y-3 ${
              darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/70'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-cyan-500" />
                  <span>Day-of-Week &amp; Temporary Schedule (Friday Sale, Weekend, Dates)</span>
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateDraft({ scheduleDays: [] })}
                    className="px-2 py-1 rounded border border-slate-300/60 dark:border-zinc-700 text-[10px] font-bold cursor-pointer"
                  >
                    Every Day
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDraft({ scheduleDays: [5] })}
                    className="px-2 py-1 rounded bg-rose-500/15 text-rose-500 text-[10px] font-bold cursor-pointer"
                  >
                    Fridays Only
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDraft({ scheduleDays: [5, 6, 0] })}
                    className="px-2 py-1 rounded bg-indigo-500/15 text-indigo-400 text-[10px] font-bold cursor-pointer"
                  >
                    Weekend (Fri–Sun)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {PROMO_WEEKDAYS.map((w) => {
                  const active = (draft.scheduleDays || []).includes(w.day);
                  return (
                    <button
                      key={w.day}
                      type="button"
                      onClick={() => toggleWeekday(w.day)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        active
                          ? 'border-cyan-500 bg-cyan-500 text-white'
                          : darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {w.short}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[10px] font-bold">Start Date / Time (Optional)</span>
                  <input
                    type="datetime-local"
                    value={toDatetimeLocalValue(draft.startsAt)}
                    onChange={(e) => updateDraft({ startsAt: e.target.value ? new Date(e.target.value).toISOString() : '' })}
                    className={inputClass}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold">End Date / Time (Optional)</span>
                  <input
                    type="datetime-local"
                    value={toDatetimeLocalValue(draft.endsAt)}
                    onChange={(e) => updateDraft({ endsAt: e.target.value ? new Date(e.target.value).toISOString() : '' })}
                    className={inputClass}
                  />
                </label>
              </div>
            </div>

            {/* Website Page & Audience */}
            <div className={`rounded-xl border p-3.5 space-y-3 ${
              darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/70'
            }`}>
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <Globe className="w-4 h-4 text-cyan-500" />
                <span>Website Page Targeting, Audience &amp; Popup Timing</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[10px] font-bold">Pages</span>
                  <select value={draft.targetScope} onChange={(e) => updateDraft({ targetScope: e.target.value })} className={inputClass}>
                    {SCOPE_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>{o.label}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold">Audience</span>
                  <select value={draft.audience} onChange={(e) => updateDraft({ audience: e.target.value })} className={inputClass}>
                    <option value="all">All Visitors</option>
                    <option value="logged-in">Logged-in Students</option>
                    <option value="guests">Guests / New Joining</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold">Popup Delay (sec)</span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={draft.delaySeconds}
                    onChange={(e) => updateDraft({ delaySeconds: Number(e.target.value) || 0 })}
                    className={inputClass}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold">Frequency</span>
                  <select value={draft.frequency} onChange={(e) => updateDraft({ frequency: e.target.value })} className={inputClass}>
                    <option value="always-per-load">Every Visit</option>
                    <option value="once-per-session">Once Per Session</option>
                    <option value="once-until-updated">Once Until Updated</option>
                  </select>
                </label>
              </div>

              {draft.targetScope === 'custom' && (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap gap-1.5">
                    {COMMON_PROMO_ROUTES.map((route) => {
                      const active = (draft.targetPaths || []).includes(route.path);
                      return (
                        <button
                          key={route.path}
                          type="button"
                          onClick={() => toggleTargetPath(route.path)}
                          className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                            active ? 'border-cyan-500 bg-cyan-500 text-white' : darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          {route.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customPathInput}
                      onChange={(e) => setCustomPathInput(e.target.value)}
                      placeholder="/pricing or /v1/practice/*"
                      className={inputClass}
                    />
                    <button type="button" onClick={addCustomPath} className="px-3 py-1.5 rounded-xl bg-cyan-500 text-white text-xs font-bold shrink-0 cursor-pointer">
                      Add Path
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Save / Cancel Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(draft.dismissible)}
            onChange={(e) => updateDraft({ dismissible: e.target.checked })}
            className="h-4 w-4 accent-cyan-500"
          />
          <span>Allow visitor to close (&times;)</span>
        </label>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className={`px-4 py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
              darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(createPromoObject({ ...draft, updatedAt: new Date().toISOString() }))}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>{saving ? 'Saving...' : isNew ? 'Save & Publish Promotion' : 'Update Promotion'}</span>
          </button>
        </div>
      </div>

      {modalPreviewOpen && <PopupPromoModal promo={draft} isPreview onClose={() => setModalPreviewOpen(false)} />}
      {floatingPreviewOpen && <FloatingPromoCard promo={draft} isPreview onDismiss={() => setFloatingPreviewOpen(false)} />}

      <PromoImageModal
        open={mediaModalOpen}
        darkMode={darkMode}
        onClose={() => setMediaModalOpen(false)}
        onSelectImage={(fileUrl) =>
          updateDraft({
            imageUrl: fileUrl,
            imageMode: draft.imageMode === 'none' || draft.imageMode === 'gift-art' ? 'side-image' : draft.imageMode,
          })
        }
      />
    </div>
  );
}
