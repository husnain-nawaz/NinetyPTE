import { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Megaphone,
  PauseCircle,
  PlayCircle,
  Plus,
  Save,
  Sparkles,
  Timer,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  COMMON_PROMO_ROUTES,
  createPromoObject,
  DashboardPromoBanner,
  FloatingPromoCard,
  PopupPromoModal,
  PROMO_GRADIENT_PRESETS,
  PROMO_STARTER_TEMPLATES,
  RightRailPromoCard,
  usePromotions,
} from '../../../frontend/src/promotions';
import { uploadLibraryFile } from '../../services/superAdminApi';
import PromoImageModal from './PromoImageModal';

const PLACEMENT_OPTIONS = [
  { id: 'dashboard-banner', label: 'Dashboard Offer Banner', desc: 'Top hero promo card inside Student Dashboard Home' },
  { id: 'popup-modal', label: 'Popup Promotional Modal', desc: 'Centered popup modal anywhere or on selected pages' },
  { id: 'floating-card', label: 'Floating Corner Popup', desc: 'Non-blocking floating promo card in bottom corner' },
  { id: 'right-rail-card', label: 'Dashboard Right Card', desc: 'Compact promo card in Student Dashboard right sidebar' },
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
  { id: 'side-image', label: 'Side Image' },
  { id: 'top-cover', label: 'Top Cover Image (Popups)' },
  { id: 'full-banner-image', label: 'Full Image Banner / Poster' },
  { id: 'none', label: 'Text Only (No Image)' },
];

function toDatetimeLocalValue(isoString) {
  if (!isoString) return '';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

/**
 * Super Admin Promotional Banners & Popup Modals Studio with live previews,
 * custom image embedding, route targeting, and MySQL persistence.
 */
export default function PromotionsManagerPanel({ darkMode }) {
  const { promotions, promotionsSaving, saveWebsitePromotions } = usePromotions();

  const [draft, setDraft] = useState(() => createPromoObject());
  const [editingId, setEditingId] = useState(null);
  const [customPathInput, setCustomPathInput] = useState('');
  const [previewMode, setPreviewMode] = useState('auto'); // 'auto' | 'banner' | 'popup-modal' | 'floating-card' | 'right-rail-card'
  const [modalPreviewOpen, setModalPreviewOpen] = useState(false);
  const [floatingPreviewOpen, setFloatingPreviewOpen] = useState(false);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const cardClass = darkMode
    ? 'rounded-2xl border border-zinc-800 bg-[#14171c] p-5'
    : 'rounded-2xl border border-slate-200 bg-white p-5';

  const inputClass = `w-full rounded-xl border px-3 py-2 text-xs font-medium ${
    darkMode
      ? 'border-zinc-700 bg-[#181c23] text-white placeholder:text-zinc-500'
      : 'border-slate-200 bg-slate-50/70 text-slate-900 placeholder:text-slate-400'
  }`;

  const clearAlerts = () => {
    setStatusMessage('');
    setErrorMessage('');
  };

  const updateDraft = (patch) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleApplyStarterTemplate = (template) => {
    clearAlerts();
    setEditingId(null);
    setDraft(createPromoObject({ ...template.promo, id: `promo-${Date.now().toString(36)}` }));
    setPreviewMode('auto');
    document.getElementById('promo-editor-studio')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleEditPromo = (promo) => {
    clearAlerts();
    setEditingId(promo.id);
    setDraft(createPromoObject(promo));
    setPreviewMode('auto');
    document.getElementById('promo-editor-studio')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleResetNew = () => {
    clearAlerts();
    setEditingId(null);
    setDraft(createPromoObject());
  };

  const handleSelectGradientPreset = (preset) => {
    updateDraft({
      gradientPreset: preset.id,
      bgFrom: preset.bgFrom,
      bgVia: preset.bgVia,
      bgTo: preset.bgTo,
      eyebrowColor: preset.eyebrowColor,
      highlightColor: preset.highlightColor,
    });
  };

  const handleToggleTargetPath = (path) => {
    const existing = Array.isArray(draft.targetPaths) ? draft.targetPaths : [];
    const next = existing.includes(path)
      ? existing.filter((item) => item !== path)
      : [...existing, path];
    updateDraft({ targetPaths: next });
  };

  const handleAddCustomPath = () => {
    const cleaned = customPathInput.trim();
    if (!cleaned) return;
    const normalized = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
    const existing = Array.isArray(draft.targetPaths) ? draft.targetPaths : [];
    if (!existing.includes(normalized)) {
      updateDraft({ targetPaths: [...existing, normalized] });
    }
    setCustomPathInput('');
  };

  const handleUploadPromoImage = async (file) => {
    if (!file) return;
    clearAlerts();
    setUploadingImage(true);
    try {
      const uploaded = await uploadLibraryFile(file, { purpose: 'image' });
      if (uploaded?.fileUrl) {
        updateDraft({
          imageUrl: uploaded.fileUrl,
          imageMode: draft.imageMode === 'none' || draft.imageMode === 'gift-art' ? 'side-image' : draft.imageMode,
        });
        setStatusMessage('Promotional image uploaded to Media Library and embedded.');
      }
    } catch (err) {
      setErrorMessage(err.message || 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const persistPromotionsList = async (nextList, message) => {
    clearAlerts();
    try {
      await saveWebsitePromotions({ promotions: nextList });
      setStatusMessage(message);
    } catch (err) {
      setErrorMessage(err.message || 'Failed to save promotional settings.');
    }
  };

  const handleSavePromotion = async () => {
    const cleanName = draft.name.trim() || 'Promotional Campaign';
    const nextPromo = createPromoObject({
      ...draft,
      id: editingId || draft.id || `promo-${Date.now().toString(36)}`,
      name: cleanName,
      updatedAt: new Date().toISOString(),
    });

    const exists = promotions.some((item) => item.id === nextPromo.id);
    const nextList = exists
      ? promotions.map((item) => (item.id === nextPromo.id ? nextPromo : item))
      : [nextPromo, ...promotions];

    await persistPromotionsList(
      nextList,
      `Saved "${cleanName}" permanently to MySQL (${nextPromo.enabled ? 'Active' : 'Paused'}).`
    );
    setEditingId(nextPromo.id);
    setDraft(nextPromo);
  };

  const handleToggleEnabled = async (promo) => {
    const nextList = promotions.map((item) =>
      item.id === promo.id
        ? { ...item, enabled: !item.enabled, updatedAt: new Date().toISOString() }
        : item
    );
    await persistPromotionsList(
      nextList,
      `"${promo.name}" is now ${!promo.enabled ? 'Live' : 'Paused'} across targeted pages.`
    );
  };

  const handleDeletePromo = async (promo) => {
    const nextList = promotions.filter((item) => item.id !== promo.id);
    if (editingId === promo.id) handleResetNew();
    await persistPromotionsList(nextList, `Deleted promotion "${promo.name}".`);
  };

  const activePreviewType = previewMode === 'auto' ? draft.placement : previewMode;

  return (
    <section aria-labelledby="promotions-heading" className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-cyan-500" />
            <h1 id="promotions-heading" className={`text-xl font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              Promotional Banners &amp; Popup Modals
            </h1>
          </div>
          <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Create dashboard offer banners, right-rail cards, and popup promotional modals for anywhere or specific website pages with image embeds &amp; live preview.
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetNew}
          className="inline-flex items-center gap-1.5 self-start px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-600 text-white text-xs font-extrabold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Promotion</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {(statusMessage || errorMessage) && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
            errorMessage
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{errorMessage || statusMessage}</span>
        </div>
      )}

      {/* Quick Starter Templates */}
      <div className={cardClass}>
        <div className="flex items-center gap-2 mb-3">
          <LayoutTemplate className="w-4 h-4 text-cyan-500" />
          <h2 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            Quick Promotional Templates
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PROMO_STARTER_TEMPLATES.map((tpl) => (
            <button
              key={tpl.templateId}
              type="button"
              onClick={() => handleApplyStarterTemplate(tpl)}
              className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                darkMode
                  ? 'border-zinc-800 bg-[#181c23] hover:border-cyan-500/60'
                  : 'border-slate-200 bg-slate-50/80 hover:border-cyan-400'
              }`}
            >
              <p className={`text-xs font-extrabold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                {tpl.templateTitle}
              </p>
              <p className={`text-[11px] mt-1 leading-snug ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                {tpl.templateSubtitle}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Saved Promotions Inventory */}
      <div className={cardClass}>
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            Saved Promotions ({promotions.length})
          </h2>
          <span className={`text-[11px] font-semibold ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Stored permanently in MySQL `site_promotions`
          </span>
        </div>

        {!promotions.length ? (
          <p className={`text-xs py-6 text-center rounded-xl border border-dashed ${
            darkMode ? 'border-zinc-800 text-zinc-400' : 'border-slate-200 text-slate-500'
          }`}>
            No promotional modals or banners created yet. Pick a template above or design one below and click &ldquo;Save &amp; Publish Promotion&rdquo;.
          </p>
        ) : (
          <div className="space-y-2.5">
            {promotions.map((promo) => (
              <div
                key={promo.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5 ${
                  editingId === promo.id
                    ? 'border-cyan-500 bg-cyan-500/5'
                    : darkMode
                      ? 'border-zinc-800 bg-[#181c23]'
                      : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-xs font-extrabold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                      {promo.name}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      promo.enabled
                        ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                        : 'bg-slate-500/15 text-slate-400 border border-slate-500/30'
                    }`}>
                      {promo.enabled ? 'Active' : 'Paused'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 bg-white text-slate-600'
                    }`}>
                      {PLACEMENT_OPTIONS.find((o) => o.id === promo.placement)?.label || promo.placement}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      darkMode ? 'bg-zinc-800 text-cyan-300' : 'bg-cyan-50 text-cyan-700'
                    }`}>
                      {promo.targetScope === 'custom'
                        ? `${promo.targetPaths?.length || 0} custom page(s)`
                        : SCOPE_OPTIONS.find((o) => o.id === promo.targetScope)?.label}
                    </span>
                  </div>
                  <p className={`text-[11px] truncate ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                    {promo.eyebrow} — {promo.headlinePrefix} {promo.headlineHighlight} {promo.headlineSuffix}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={promotionsSaving}
                    onClick={() => handleToggleEnabled(promo)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      promo.enabled
                        ? darkMode ? 'border-zinc-700 text-amber-300 hover:border-amber-400' : 'border-slate-200 text-amber-700 hover:bg-amber-50'
                        : darkMode ? 'border-zinc-700 text-emerald-300 hover:border-emerald-400' : 'border-slate-200 text-emerald-700 hover:bg-emerald-50'
                    }`}
                  >
                    {promo.enabled ? <PauseCircle className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
                    <span>{promo.enabled ? 'Pause' : 'Enable'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleEditPromo(promo)}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      darkMode ? 'border-zinc-700 text-zinc-200 hover:border-cyan-400' : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-400'
                    }`}
                  >
                    Edit &amp; Preview
                  </button>

                  <button
                    type="button"
                    disabled={promotionsSaving}
                    onClick={() => handleDeletePromo(promo)}
                    aria-label={`Delete ${promo.name}`}
                    className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                      darkMode ? 'border-zinc-700 text-zinc-400 hover:text-rose-400' : 'border-slate-200 text-slate-500 hover:text-rose-600'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Preview Canvas */}
      <div className={cardClass}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-cyan-500" />
            <h2 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              Live Preview — How Users Will See It
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'auto', label: 'Match Placement' },
              { id: 'dashboard-banner', label: 'Banner' },
              { id: 'right-rail-card', label: 'Sidebar Card' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreviewMode(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border ${
                  previewMode === tab.id
                    ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                    : darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setModalPreviewOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview as Center Popup</span>
            </button>
            <button
              type="button"
              onClick={() => setFloatingPreviewOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-extrabold cursor-pointer"
            >
              <span>{floatingPreviewOpen ? 'Close Floating Preview' : 'Preview Floating Corner'}</span>
            </button>
          </div>
        </div>

        <div className={`rounded-2xl border p-4 ${darkMode ? 'border-zinc-800 bg-[#0b0e14]' : 'border-slate-200 bg-slate-100/70'}`}>
          {activePreviewType === 'right-rail-card' ? (
            <div className="max-w-sm mx-auto">
              <RightRailPromoCard promo={draft} isPreview />
            </div>
          ) : activePreviewType === 'popup-modal' || activePreviewType === 'floating-card' ? (
            <div className="space-y-3">
              <DashboardPromoBanner promo={draft} isPreview />
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 px-1">
                <span>
                  Inline layout shown above — click <strong>&ldquo;Preview as Center Popup&rdquo;</strong> or <strong>&ldquo;Preview Floating Corner&rdquo;</strong> above to test full overlay behavior.
                </span>
              </div>
            </div>
          ) : (
            <DashboardPromoBanner promo={draft} isPreview />
          )}
        </div>
      </div>

      {/* Promotion Editor Form */}
      <div id="promo-editor-studio" className={cardClass}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div>
            <h2 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              {editingId ? `Editing: ${draft.name}` : 'Create Promotional Modal or Banner'}
            </h2>
            <p className={`text-xs ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
              Configure text copy, image embed, colors, countdown timer, and where it displays across the site.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(draft.enabled)}
              onChange={(e) => updateDraft({ enabled: e.target.checked })}
              className="h-4 w-4 rounded accent-cyan-500"
            />
            <span>Active on Website</span>
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Column 1: Content & Image Embed */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-bold">Internal Name</span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => updateDraft({ name: e.target.value })}
                  className={inputClass}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold">Eyebrow Badge Text</span>
                <input
                  type="text"
                  value={draft.eyebrow}
                  placeholder="HURRY! LIMITED TIME OFFER"
                  onChange={(e) => updateDraft({ eyebrow: e.target.value })}
                  className={inputClass}
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] font-bold">Headline Start</span>
                <input
                  type="text"
                  value={draft.headlinePrefix}
                  placeholder="Get"
                  onChange={(e) => updateDraft({ headlinePrefix: e.target.value })}
                  className={inputClass}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold">Highlight Offer</span>
                <input
                  type="text"
                  value={draft.headlineHighlight}
                  placeholder="20% Off"
                  onChange={(e) => updateDraft({ headlineHighlight: e.target.value })}
                  className={inputClass}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold">Headline End</span>
                <input
                  type="text"
                  value={draft.headlineSuffix}
                  placeholder="Premium Plans"
                  onChange={(e) => updateDraft({ headlineSuffix: e.target.value })}
                  className={inputClass}
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-bold">Subtitle / Description (Great for Popups)</span>
              <textarea
                rows={2}
                value={draft.description}
                placeholder="Optional extra message displayed under the headline"
                onChange={(e) => updateDraft({ description: e.target.value })}
                className={inputClass}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-bold">Feature Pills (Comma-separated, up to 6)</span>
              <input
                type="text"
                value={(draft.features || []).join(', ')}
                onChange={(e) =>
                  updateDraft({
                    features: e.target.value
                      .split(',')
                      .map((item) => item.trim())
                      .filter(Boolean)
                      .slice(0, 6),
                  })
                }
                placeholder="Premium Access, AI Feedback, Unlimited Practice, Unlimited MockTest"
                className={inputClass}
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-bold">Button Text (Optional CTA)</span>
                <input
                  type="text"
                  value={draft.ctaLabel}
                  placeholder="Claim Offer"
                  onChange={(e) => updateDraft({ ctaLabel: e.target.value })}
                  className={inputClass}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold">Click / Button Link URL</span>
                <input
                  type="text"
                  value={draft.ctaUrl}
                  placeholder="/v1/buy-subscription or https://..."
                  onChange={(e) => updateDraft({ ctaUrl: e.target.value })}
                  className={inputClass}
                />
              </label>
            </div>

            {/* Image Embed Block */}
            <div className={`rounded-xl border p-3.5 space-y-3 ${
              darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/70'
            }`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-cyan-500" />
                  <span>Image Embed &amp; Visual Artwork</span>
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
                        handleUploadPromoImage(file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setMediaModalOpen(true)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      darkMode ? 'border-zinc-700 text-zinc-200 hover:border-cyan-400' : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Library
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[10px] font-bold">Image Display Layout</span>
                  <select
                    value={draft.imageMode}
                    onChange={(e) => updateDraft({ imageMode: e.target.value })}
                    className={inputClass}
                  >
                    {IMAGE_MODES.map((m) => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold">Embedded Image URL</span>
                  <input
                    type="text"
                    value={draft.imageUrl}
                    placeholder="Upload, pick from Library, or paste https://..."
                    onChange={(e) => updateDraft({ imageUrl: e.target.value })}
                    className={inputClass}
                  />
                </label>
              </div>

              {draft.imageUrl && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/70 dark:border-zinc-700 p-2 bg-white/60 dark:bg-[#14171c]">
                  <img
                    src={draft.imageUrl}
                    alt={draft.imageAlt || 'Embedded promo preview'}
                    className="h-12 w-20 rounded object-contain bg-slate-900/10"
                  />
                  <button
                    type="button"
                    onClick={() => updateDraft({ imageUrl: '' })}
                    className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                  >
                    Remove Image
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Column 2: Placement, Page Targeting, Timer & Colors */}
          <div className="space-y-4">
            {/* Placement */}
            <div className="space-y-2">
              <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-cyan-500" />
                <span>Promotional Modal / Banner Type</span>
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                    <p className={`text-xs font-bold ${draft.placement === opt.id ? 'text-cyan-500' : ''}`}>
                      {opt.label}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Route & Page Targeting */}
            <div className={`rounded-xl border p-3.5 space-y-3 ${
              darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/70'
            }`}>
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <Globe className="w-4 h-4 text-cyan-500" />
                <span>Where Should This Show? (Any Page or Specific Pages)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[10px] font-bold">Website Page Scope</span>
                  <select
                    value={draft.targetScope}
                    onChange={(e) => updateDraft({ targetScope: e.target.value })}
                    className={inputClass}
                  >
                    {SCOPE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] font-bold">Visitor Audience</span>
                  <select
                    value={draft.audience}
                    onChange={(e) => updateDraft({ audience: e.target.value })}
                    className={inputClass}
                  >
                    <option value="all">All Visitors</option>
                    <option value="logged-in">Logged-in Students Only</option>
                    <option value="guests">Logged-out Guests Only</option>
                  </select>
                </label>
              </div>

              {draft.targetScope === 'custom' && (
                <div className="space-y-2.5 pt-1">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                    Select specific pages or add custom URL path (supports wildcards like `/v1/practice/*`):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMON_PROMO_ROUTES.map((route) => {
                      const active = (draft.targetPaths || []).includes(route.path);
                      return (
                        <button
                          key={route.path}
                          type="button"
                          onClick={() => handleToggleTargetPath(route.path)}
                          className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                            active
                              ? 'border-cyan-500 bg-cyan-500 text-white'
                              : darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 bg-white text-slate-700'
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
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomPath();
                        }
                      }}
                      placeholder="/pricing or /v1/mock-test/*"
                      className={inputClass}
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomPath}
                      className="px-3 py-1.5 rounded-xl bg-cyan-500 text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      Add Path
                    </button>
                  </div>
                  {(draft.targetPaths || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {draft.targetPaths.map((p) => (
                        <span
                          key={p}
                          className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 text-[10px] font-mono text-cyan-500"
                        >
                          {p}
                          <button type="button" onClick={() => handleToggleTargetPath(p)} className="font-bold cursor-pointer">
                            &times;
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(draft.placement === 'popup-modal' || draft.placement === 'floating-card') && (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold">Popup Delay (seconds)</span>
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
                    <span className="text-[10px] font-bold">Display Frequency</span>
                    <select
                      value={draft.frequency}
                      onChange={(e) => updateDraft({ frequency: e.target.value })}
                      className={inputClass}
                    >
                      <option value="always-per-load">Every Page Visit</option>
                      <option value="once-per-session">Once Per Session (Until Closed)</option>
                      <option value="once-until-updated">Once Until Edited Again</option>
                    </select>
                  </label>
                </div>
              )}
            </div>

            {/* Countdown Settings */}
            <div className={`rounded-xl border p-3.5 space-y-2.5 ${
              darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/70'
            }`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                  <Timer className="w-4 h-4 text-cyan-500" />
                  <span>Countdown Timer</span>
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.showCountdown)}
                    onChange={(e) => updateDraft({ showCountdown: e.target.checked })}
                    className="h-3.5 w-3.5 accent-cyan-500"
                  />
                  <span>Show Countdown</span>
                </label>
              </div>

              {draft.showCountdown && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold">Label</span>
                    <input
                      type="text"
                      value={draft.countdownLabel}
                      onChange={(e) => updateDraft({ countdownLabel: e.target.value })}
                      className={inputClass}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold">Fixed End Date/Time</span>
                    <input
                      type="datetime-local"
                      value={toDatetimeLocalValue(draft.countdownEndsAt)}
                      onChange={(e) =>
                        updateDraft({
                          countdownEndsAt: e.target.value ? new Date(e.target.value).toISOString() : '',
                        })
                      }
                      className={inputClass}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold">Or Rolling Hours</span>
                    <input
                      type="number"
                      min={0}
                      max={720}
                      value={draft.rollingHours}
                      onChange={(e) => updateDraft({ rollingHours: Number(e.target.value) || 0 })}
                      className={inputClass}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Gradient & Highlight Colors */}
            <div className={`rounded-xl border p-3.5 space-y-3 ${
              darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/70'
            }`}>
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <Sparkles className="w-4 h-4 text-cyan-500" />
                <span>Promo Card Colors</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PROMO_GRADIENT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectGradientPreset(preset)}
                    className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold text-white cursor-pointer ${
                      draft.gradientPreset === preset.id ? 'ring-2 ring-cyan-400 border-white' : 'border-white/20 opacity-85 hover:opacity-100'
                    }`}
                    style={{
                      background: `linear-gradient(90deg, ${preset.bgFrom}, ${preset.bgVia}, ${preset.bgTo})`,
                    }}
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[
                  { key: 'bgFrom', label: 'Start' },
                  { key: 'bgVia', label: 'Mid' },
                  { key: 'bgTo', label: 'End' },
                  { key: 'highlightColor', label: 'Highlight' },
                  { key: 'eyebrowColor', label: 'Eyebrow' },
                ].map(({ key, label }) => (
                  <label key={key} className="space-y-1 text-center">
                    <span className="block text-[10px] font-bold">{label}</span>
                    <input
                      type="color"
                      value={draft[key] || '#04234d'}
                      onChange={(e) => updateDraft({ [key]: e.target.value, gradientPreset: 'custom' })}
                      className="h-8 w-full cursor-pointer rounded-lg border border-slate-300/60 bg-transparent p-0"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Save Bar */}
        <div className="mt-6 pt-4 border-t border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(draft.dismissible)}
              onChange={(e) => updateDraft({ dismissible: e.target.checked })}
              className="h-4 w-4 accent-cyan-500"
            />
            <span>Allow visitor to close / dismiss (&times;)</span>
          </label>

          <button
            type="button"
            disabled={promotionsSaving}
            onClick={handleSavePromotion}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-600 text-white text-xs font-extrabold shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{promotionsSaving ? 'Saving to Database...' : editingId ? 'Update & Save Promotion' : 'Save & Publish Promotion'}</span>
          </button>
        </div>
      </div>

      {/* Live Overlay Modals for Super Admin Preview */}
      {modalPreviewOpen && (
        <PopupPromoModal
          promo={draft}
          isPreview
          onClose={() => setModalPreviewOpen(false)}
        />
      )}
      {floatingPreviewOpen && (
        <FloatingPromoCard
          promo={draft}
          isPreview
          onDismiss={() => setFloatingPreviewOpen(false)}
        />
      )}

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
    </section>
  );
}
