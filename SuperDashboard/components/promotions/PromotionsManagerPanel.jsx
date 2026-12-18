import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Globe,
  MapPin,
  Megaphone,
  PanelTop,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  DashboardPromoBanner,
  FloatingPromoCard,
  PopupPromoModal,
  PROMO_CATEGORIES,
  PromoRemainingClockBadge,
  RightRailPromoCard,
  usePromotions,
} from '../../../frontend/src/promotions';
import TopAnnouncementBar from '../../../frontend/src/promotions/TopAnnouncementBar';
import {
  ANNOUNCEMENT_BAR_STYLES,
  normalizeAnnouncementBarStyle,
} from '../../../backend/shared/announcementBarStyles.js';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { notify } from '../../../frontend/src/notifications';
import useSuccessNotice from '../useSuccessNotice';
import PromoEditorView from './PromoEditorView';
import AnnouncementBarEditor from './AnnouncementBarEditor';

const PLACEMENT_LABELS = {
  'dashboard-banner': 'Dashboard Banner',
  'popup-modal': 'Popup Modal',
  'floating-card': 'Floating Popup',
  'right-rail-card': 'Sidebar Card',
  'top-bar': 'Announcement Bar',
};

function formatScheduleLabel(promo) {
  if (promo.placement === 'top-bar') {
    return promo.startsAt || promo.endsAt ? 'Scheduled' : 'Until Paused';
  }
  const days = promo.scheduleDays || [];
  if (days.length === 1 && days[0] === 5) return 'Fridays Only';
  if (days.length === 3 && days.includes(5) && days.includes(6) && days.includes(0)) return 'Fri–Sun';
  if (days.length > 0) return `${days.length} Day(s)/Wk`;
  return 'Every Day';
}

function formatCountryLabel(promo) {
  if (promo.countryScope !== 'specific') {
    return 'All Countries';
  }
  return promo.targetCountries?.join(', ') || (promo.placement === 'top-bar' ? 'No Countries Selected' : 'All Countries');
}

/**
 * Clean Super Admin Promotions hub: displays only created promotions by default,
 * and opens the guided PromoEditorView on "+ New Promotion" or "Edit" with Cancel support.
 */
export default function PromotionsManagerPanel({ darkMode }) {
  const { promotions, visitorCountry, promotionsSaving, saveWebsitePromotions } = usePromotions();
  const [editorState, setEditorState] = useState(null);
  const [filterCountry, setFilterCountry] = useState('all');
  const [previewPromoId, setPreviewPromoId] = useState(null);
  const [pendingDeletePromo, setPendingDeletePromo] = useState(null);
  const [statusMessage, setStatusMessage] = useSuccessNotice();
  const [errorMessage, setErrorMessage] = useState('');
  const previewingPromo = promotions.find((promo) => promo.id === previewPromoId);

  const cardClass = darkMode
    ? 'rounded-2xl border border-zinc-800 bg-[#14171c] p-5'
    : 'rounded-2xl border border-slate-200 bg-white p-5';

  const usedCountries = useMemo(() => {
    const codes = new Set();
    for (const promo of promotions || []) {
      if (promo.countryScope === 'specific') {
        for (const c of promo.targetCountries || []) codes.add(c);
      }
    }
    return [...codes];
  }, [promotions]);

  const visiblePromotions = useMemo(() => {
    if (filterCountry === 'all') return promotions || [];
    if (filterCountry === 'global') {
      return (promotions || []).filter((p) => p.countryScope !== 'specific');
    }
    return (promotions || []).filter(
      (p) => p.countryScope === 'specific' && (p.targetCountries || []).includes(filterCountry)
    );
  }, [promotions, filterCountry]);

  const persistPromotionsList = async (nextList, message, { type = 'updated', label = '' } = {}) => {
    setStatusMessage('');
    setErrorMessage('');
    try {
      if (nextList.length > 40) throw new Error('Promotions can store up to 40 items. Delete an existing item before adding another.');
      await saveWebsitePromotions({ promotions: nextList });
      setStatusMessage(message);
      const toastFn = notify[type] || notify.updated;
      toastFn(label || message, { recordAdmin: true, section: 'Promotions' });
      return true;
    } catch (err) {
      setErrorMessage(err.message || 'Failed to save promotional settings.');
      notify.error(err.message || 'Failed to save promotional settings.');
      return false;
    }
  };

  const openEditor = (placement, promo = null) => {
    setErrorMessage('');
    setStatusMessage('');
    setEditorState({ placement, promo });
  };

  if (editorState) {
    const Editor = editorState.placement === 'top-bar' ? AnnouncementBarEditor : PromoEditorView;
    return (
      <Editor
        key={editorState.promo?.id || editorState.placement}
        initialPromo={editorState.promo}
        isNew={!editorState.promo}
        darkMode={darkMode}
        saving={promotionsSaving}
        saveError={errorMessage}
        onCancel={() => setEditorState(null)}
        onSave={async (savedPromo) => {
          const exists = (promotions || []).some((item) => item.id === savedPromo.id);
          const nextList = exists
            ? promotions.map((item) => (item.id === savedPromo.id ? savedPromo : item))
            : [savedPromo, ...(promotions || [])];
          const saved = await persistPromotionsList(
            nextList,
            `${exists ? 'Updated' : 'Created'} "${savedPromo.name}".`,
            { type: exists ? 'updated' : 'created' }
          );
          if (saved) setEditorState(null);
        }}
      />
    );
  }

  return (
    <section aria-labelledby="promotions-heading" className="space-y-5">
      {/* Clean Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-cyan-500" />
            <h1 id="promotions-heading" className={`text-xl font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              Promotions
            </h1>
            {visitorCountry && (
              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 bg-white text-slate-600'
              }`}>
                <Globe className="w-3 h-3 text-cyan-500" />
                <span>Your Region: {visitorCountry}</span>
              </span>
            )}
          </div>
          <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Manage offers, popups, and top announcement bars for the student dashboard.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 self-start">
          <button
            type="button"
            onClick={() => openEditor('top-bar')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-extrabold hover:border-cyan-500 ${
              darkMode ? 'border-zinc-700 text-zinc-200' : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <PanelTop aria-hidden="true" className="h-4 w-4 text-cyan-500" />
            <span>New Announcement Bar</span>
          </button>
          <button
            type="button"
            onClick={() => openEditor('dashboard-banner')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-600 text-white text-xs font-extrabold shadow-xs cursor-pointer"
          >
            <Plus aria-hidden="true" className="w-4 h-4" />
            <span>New Promotion</span>
          </button>
        </div>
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

      {/* Optional Country Filter Strip when multiple regions exist */}
      {promotions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `All Created (${promotions.length})` },
            { id: 'global', label: 'All Countries' },
            ...usedCountries.map((code) => ({ id: code, label: `Country: ${code}` })),
          ].map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilterCountry(chip.id)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition ${
                filterCountry === chip.id
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                  : darkMode
                    ? 'border-zinc-800 bg-[#14171c] text-zinc-300 hover:border-zinc-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {/* Created Promotions List ONLY */}
      {!visiblePromotions.length ? (
        <div className={`${cardClass} text-center py-12 space-y-3`}>
          <div className="mx-auto w-12 h-12 rounded-2xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center">
            <Megaphone className="w-6 h-6" />
          </div>
          <h2 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            {promotions.length ? 'No promotions match this filter' : 'No promotions created yet'}
          </h2>
          <p className={`text-xs max-w-md mx-auto ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Click &ldquo;New Promotion&rdquo; to create country-specific offers (Diwali, Eid, New Joining, Friday Sales), dashboard banners, or popup modals.
          </p>
          <div>
            <button
              type="button"
              onClick={() => openEditor('dashboard-banner')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-600 text-white text-xs font-extrabold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Promotion</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {visiblePromotions.map((promo) => {
            const categoryLabel = PROMO_CATEGORIES.find((c) => c.id === promo.campaignCategory)?.label || 'Offer';
            const isAnnouncement = promo.placement === 'top-bar';
            return (
              <div key={promo.id} className={cardClass}>
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className="h-12 w-16 rounded-xl shrink-0 border border-white/15 flex items-center justify-center overflow-hidden text-[10px] font-black text-white"
                      style={{ background: `linear-gradient(120deg, ${promo.bgFrom || '#04234d'}, ${promo.bgTo || '#0b6880'})` }}
                    >
                      {promo.imageUrl && promo.imageMode !== 'none' ? (
                        <img src={promo.imageUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span>{promo.headlineHighlight || (isAnnouncement ? 'NOTICE' : 'OFFER')}</span>
                      )}
                    </div>

                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                          {promo.name}
                        </h3>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          promo.enabled
                            ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                            : 'bg-slate-500/15 text-slate-400 border border-slate-500/30'
                        }`}>
                          {promo.enabled ? 'Active' : 'Paused'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}>
                          {PLACEMENT_LABELS[promo.placement] || promo.placement}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          darkMode ? 'bg-indigo-500/15 text-indigo-300' : 'bg-indigo-50 text-indigo-700'
                        }`}>
                          {isAnnouncement
                            ? ANNOUNCEMENT_BAR_STYLES[normalizeAnnouncementBarStyle(promo.announcementStyle)]
                            : promo.festivalName || categoryLabel}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-zinc-400">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <MapPin className="w-3 h-3 text-cyan-500" />
                          {formatCountryLabel(promo)}
                        </span>
                        <span>Schedule: {formatScheduleLabel(promo)}</span>
                        {!isAnnouncement && <PromoRemainingClockBadge promo={promo} darkMode={darkMode} />}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewPromoId(previewingPromo?.id === promo.id ? null : promo.id)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        darkMode ? 'border-zinc-700 text-zinc-200 hover:border-cyan-400' : 'border-slate-200 text-slate-700 hover:border-cyan-400'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>

                    <button
                      type="button"
                      disabled={promotionsSaving}
                      onClick={() =>
                        persistPromotionsList(
                          promotions.map((item) =>
                            item.id === promo.id
                              ? { ...item, enabled: !item.enabled, updatedAt: new Date().toISOString() }
                              : item
                          ),
                          `"${promo.name}" is now ${!promo.enabled ? 'Active' : 'Paused'}.`,
                          { type: 'updated', label: `"${promo.name}" set to ${!promo.enabled ? 'Active' : 'Paused'}.` }
                        )
                      }
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        promo.enabled
                          ? darkMode ? 'border-zinc-700 text-amber-300' : 'border-slate-200 text-amber-700'
                          : darkMode ? 'border-zinc-700 text-emerald-300' : 'border-slate-200 text-emerald-700'
                      }`}
                    >
                      {promo.enabled ? <PauseCircle className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
                      <span>{promo.enabled ? 'Pause' : 'Enable'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditor(promo.placement, promo)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        darkMode ? 'border-zinc-700 text-zinc-200 hover:border-cyan-400' : 'border-slate-200 text-slate-700 hover:border-cyan-400'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      disabled={promotionsSaving}
                      aria-label={`Delete ${promo.name}`}
                      onClick={() => setPendingDeletePromo(promo)}
                      className={`p-2 rounded-xl border text-xs cursor-pointer ${
                        darkMode ? 'border-zinc-700 text-zinc-400 hover:text-rose-400' : 'border-slate-200 text-slate-500 hover:text-rose-600'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {previewingPromo?.id === promo.id && !['popup-modal', 'floating-card'].includes(previewingPromo.placement) && (
                  <div className="mt-4 pt-4 border-t border-slate-200 dark:border-zinc-800">
                    {isAnnouncement ? (
                      <div className="overflow-hidden rounded-lg"><TopAnnouncementBar promo={promo} isPreview /></div>
                    ) : previewingPromo.placement === 'right-rail-card' ? (
                      <div className="max-w-sm">
                        <RightRailPromoCard promo={previewingPromo} isPreview />
                      </div>
                    ) : (
                      <DashboardPromoBanner promo={previewingPromo} isPreview />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {previewingPromo?.placement === 'popup-modal' && (
        <PopupPromoModal promo={previewingPromo} isPreview onClose={() => setPreviewPromoId(null)} />
      )}
      {previewingPromo?.placement === 'floating-card' && (
        <FloatingPromoCard promo={previewingPromo} isPreview onDismiss={() => setPreviewPromoId(null)} />
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDeletePromo)}
        title={pendingDeletePromo?.placement === 'top-bar' ? 'Delete Announcement Bar?' : 'Delete Promotion?'}
        message="This item will be permanently deleted and stop appearing to visitors."
        itemLabel={pendingDeletePromo?.name || ''}
        darkMode={darkMode}
        busy={promotionsSaving}
        onCancel={() => setPendingDeletePromo(null)}
        onConfirm={async () => {
          if (!pendingDeletePromo) return;
          const target = pendingDeletePromo;
          const deleted = await persistPromotionsList(
            promotions.filter((item) => item.id !== target.id),
            `Deleted "${target.name}".`,
            { type: 'deleted', label: `Deleted promotion "${target.name}".` }
          );
          if (deleted) setPendingDeletePromo(null);
        }}
      />
    </section>
  );
}
