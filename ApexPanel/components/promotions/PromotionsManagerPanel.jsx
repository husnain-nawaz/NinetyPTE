import { ApexPanelPageHeading } from '../ApexPanelPagePin';
import { useEffect, useId, useRef, useState } from 'react';
import { ListRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Ellipsis, Eye, Megaphone, PanelTop, Pause, Pencil, Play, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { PROMO_COUNTRIES, usePromotions } from '../../../frontend/src/promotions';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import PermanentDeleteButton from '../recycle-bin/PermanentDeleteButton';
import RecycleBinConfirmation from '../recycle-bin/RecycleBinConfirmation';
import RecycleBinToggle from '../recycle-bin/RecycleBinToggle';
import { promotionsRecycleBin } from '../recycle-bin/uiRecycleBinApi';
import useRecycleBin from '../recycle-bin/useRecycleBin';
import { notify } from '../../../frontend/src/notifications';
import AccountConfirmationDialog from '../AccountConfirmationDialog';
import { fetchPromotionDiscounts } from '../discounts/discountApi';
import { SYSTEM_DISCOUNTS } from '../../../backend/shared/systemDiscounts';
import useSuccessNotice from '../useSuccessNotice';
import AnnouncementBarEditor from './AnnouncementBarEditor';
import PromoEditorView from './PromoEditorView';
import { promotionInput, promotionPanel, promotionPrimary, promotionSecondary } from './PromotionEditorLayout';
import PromotionPreview from './PromotionPreview';

const placementLabels = {
  'dashboard-banner': 'Dashboard banner',
  'popup-modal': 'Popup modal',
  'floating-card': 'Floating popup',
  'right-rail-card': 'Sidebar card',
  'top-bar': 'Announcement bar',
};

const countryNames = new Map(PROMO_COUNTRIES.map(({ code, name }) => [code, name]));

function countryLabel(promo) {
  if (promo.countryScope !== 'specific') return 'All countries';
  if (promo.targetCountries?.length) return promo.targetCountries.join(', ');
  return 'No countries selected';
}

function PromotionActions({ promo, saving, previewOpen, onPreview, onEdit, onToggleEnabled, onDelete, onRestore, onPurge }) {
  const [expanded, setExpanded] = useState(false);
  const triggerRef = useRef(null);
  const actionsId = useId();
  const menuButton = 'flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:opacity-50 dark:hover:bg-zinc-800';
  const iconAction = `${promotionSecondary} max-sm:size-11 max-sm:justify-center max-sm:px-0`;
  const closeActions = () => {
    triggerRef.current?.focus({ preventScroll: true });
    setExpanded(false);
  };

  return (
    <div className="ml-auto flex shrink-0 items-center gap-2">
      {onRestore ? <button type="button" aria-label={`Restore ${promo.name}`} title="Restore" aria-haspopup="dialog" onClick={onRestore} className={iconAction}>
        <RotateCcw aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Restore</span>
      </button> : <button type="button" aria-label={'Edit ' + promo.name} title="Edit" onClick={onEdit} disabled={saving} className={iconAction}>
        <Pencil aria-hidden="true" className="size-3.5" />
        <span className="sr-only sm:not-sr-only">Edit</span>
      </button>}
      {onPurge && <PermanentDeleteButton label={promo.name} onClick={onPurge} />}
      <button
        type="button"
        aria-label={(previewOpen ? 'Hide preview of ' : 'Preview ') + promo.name}
        aria-expanded={previewOpen}
        title={previewOpen ? 'Hide preview' : 'Preview'}
        onClick={onPreview}
        className={promotionSecondary + ' size-11 px-0! sm:size-10 aria-expanded:border-cyan-600 aria-expanded:text-cyan-700 dark:aria-expanded:text-cyan-300'}
      >
        <Eye aria-hidden="true" className="size-4" />
      </button>
      {!onRestore && <div
        className="relative"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && expanded) closeActions();
        }}
      >
        <button
          ref={triggerRef}
          type="button"
          aria-label={'More actions for ' + promo.name}
          title="More actions"
          aria-expanded={expanded}
          aria-controls={expanded ? actionsId : undefined}
          onClick={() => setExpanded(!expanded)}
          className={promotionSecondary + ' size-11 px-0! sm:size-10'}
        >
          <Ellipsis aria-hidden="true" className="size-4" />
        </button>
        {expanded && (
          <div id={actionsId} className={promotionPanel + ' absolute right-0 bottom-full z-20 mb-1.5 w-36 space-y-0.5 p-1.5 shadow-lg'}>
            <button type="button" aria-haspopup="dialog" disabled={saving} onClick={() => { closeActions(); onToggleEnabled(); }} className={menuButton}>
              {promo.enabled ? <Pause aria-hidden="true" className="size-4" /> : <Play aria-hidden="true" className="size-4" />}
              {promo.enabled ? 'Pause' : 'Resume'}
            </button>
            <button type="button" disabled={saving} onClick={() => { closeActions(); onDelete(); }} className={menuButton + ' text-rose-700 dark:text-rose-300'}>
              <Trash2 aria-hidden="true" className="size-4" />
              Delete
            </button>
          </div>
        )}
      </div>}
    </div>
  );
}

export default function PromotionsManagerPanel({ darkMode, canSeeDiscounts }) {
  const { promotions, promotionsConfig, promotionsAvailable, promotionsLoading, promotionsSaving, saveWebsitePromotions, refreshWebsitePromotions } = usePromotions();
  const [editorState, setEditorState] = useState(null);
  const [group, setGroup] = useState('campaigns');
  const [query, setQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterCountry, setFilterCountry] = useState('all');
  const [previewPromoId, setPreviewPromoId] = useState(null);
  const [pendingDeletePromo, setPendingDeletePromo] = useState(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const [pendingStatusChange, setPendingStatusChange] = useState(null);
  const [statusMessage, setStatusMessage] = useSuccessNotice();
  const [errorMessage, setErrorMessage] = useState('');
  const bin = useRecycleBin(showDeleted, promotionsRecycleBin, async (promo, action) => {
    setStatusMessage(action === 'restore' ? `Restored “${promo.name}”.` : `Permanently deleted “${promo.name}”.`);
    if (action === 'restore') await refreshWebsitePromotions({ force: true });
  });
  const displayed = showDeleted ? bin.items : promotions;
  const listLoading = showDeleted ? bin.loading : promotionsLoading;
  const listError = showDeleted ? bin.error : !promotionsAvailable && !promotionsLoading;
  const [discountOptions, setDiscountOptions] = useState({ records: [], loading: true, error: '' });
  const [discountRefresh, setDiscountRefresh] = useState(0);
  const needsDiscounts = Boolean(editorState) || displayed.some((promo) => promo.discountId);
  const discountById = new Map(discountOptions.records.map((discount) => [discount.id, discount]));

  useEffect(() => {
    if (!needsDiscounts) return;
    const controller = new AbortController();
    setDiscountOptions((options) => ({ ...options, loading: true, error: '' }));
    fetchPromotionDiscounts({ signal: controller.signal })
      .then((records) => {
        if (!controller.signal.aborted) setDiscountOptions({ records, loading: false, error: '' });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDiscountOptions((options) => ({ ...options, loading: false, error: 'Could not load discount codes.' }));
        }
      });
    return () => controller.abort();
  }, [needsDiscounts, discountRefresh]);

  const isAnnouncements = group === 'announcements';
  const groupPromotions = displayed.filter((promo) => (promo.placement === 'top-bar') === isAnnouncements);
  const newPlacement = isAnnouncements ? 'top-bar' : 'dashboard-banner';
  const createLabel = isAnnouncements ? 'New announcement bar' : 'New promotion';
  const usedCountries = [...new Set(groupPromotions.flatMap((promo) => promo.countryScope === 'specific' ? promo.targetCountries || [] : []))].sort();
  const country = usedCountries.includes(filterCountry) || filterCountry === 'global' ? filterCountry : 'all';
  const search = query.trim().toLowerCase();
  const visiblePromotions = groupPromotions.filter((promo) =>
    [promo.name, placementLabels[promo.placement], promo.description, promo.headlineHighlight].some((value) => value?.toLowerCase().includes(search)) &&
    (filterStatus === 'all' || promo.enabled === (filterStatus === 'enabled')) &&
    (country === 'all' || (country === 'global' ? promo.countryScope !== 'specific' : promo.countryScope === 'specific' && promo.targetCountries?.includes(country)))
  );

  function resetFilters() {
    setQuery('');
    setFilterStatus('all');
    setFilterCountry('all');
  }

  async function persistPromotionsList(nextList, message, type = 'updated') {
    setStatusMessage('');
    setErrorMessage('');
    try {
      if (nextList.length > 40) throw new Error('Promotions can store up to 40 items. Delete an existing item before adding another.');
      await saveWebsitePromotions({ promotions: nextList, revision: promotionsConfig.revision });
      setStatusMessage(message);
      notify[type](message, { recordAdmin: true, section: 'Promotions' });
      return true;
    } catch (err) {
      const message = err.message || 'Failed to save promotional settings.';
      setErrorMessage(message);
      notify.error(message);
      return false;
    }
  }

  function openEditor(placement, promo = null) {
    setErrorMessage('');
    setStatusMessage('');
    setPreviewPromoId(null);
    setEditorState({ placement, promo });
    setDiscountRefresh((current) => current + 1);
  }

  async function saveEditedPromotion(promo) {
    const exists = promotions.some((item) => item.id === promo.id);
    if (editorState.promo && !exists) {
      setErrorMessage('This promotion was removed. Return to the list to refresh.');
      return;
    }
    const savedPromo = { ...promo, updatedAt: new Date().toISOString() };
    const nextList = exists
      ? promotions.map((item) => (item.id === savedPromo.id ? savedPromo : item))
      : [savedPromo, ...promotions];
    const saved = await persistPromotionsList(
      nextList,
      `${exists ? 'Updated' : 'Created'} “${savedPromo.name}”.`,
      exists ? 'updated' : 'created',
    );
    if (saved) {
      resetFilters();
      setEditorState(null);
    }
  }

  function requestEditorSave(promo) {
    if (promo.enabled && promo.placement !== 'top-bar' && !promo.discountId) {
      setErrorMessage('Choose a linked discount before publishing this promotion.');
      return;
    }
    if (promo.countryScope === 'specific' && !promo.targetCountries?.length) {
      setErrorMessage('Select at least one target country.');
      return;
    }
    const current = promotions.find((item) => item.id === promo.id);
    if (promo.enabled === Boolean(current?.enabled)) {
      saveEditedPromotion(promo);
      return;
    }
    const action = promo.enabled ? (current ? 'Resume' : 'Publish') : 'Pause';
    setPendingStatusChange({ promo, action });
  }

  function confirmStatusChange() {
    const { promo, action } = pendingStatusChange;
    setPendingStatusChange(null);
    if (editorState) {
      saveEditedPromotion(promo);
      return;
    }
    const current = promotions.find((item) => item.id === promo.id);
    if (!current || current.enabled === promo.enabled) return;
    persistPromotionsList(
      promotions.map((item) => item.id === promo.id ? { ...item, enabled: promo.enabled, updatedAt: new Date().toISOString() } : item),
      `${action === 'Pause' ? 'Paused' : 'Resumed'} “${current.name}”.`,
    );
  }

  const statusConfirmation = pendingStatusChange && (
    <AccountConfirmationDialog
      title={`${pendingStatusChange.action} ${pendingStatusChange.promo.placement === 'top-bar' ? 'announcement bar' : 'promotion'}?`}
      description={pendingStatusChange.promo.enabled
        ? `“${pendingStatusChange.promo.name}” can appear to visitors when its schedule and targeting rules match.`
        : `“${pendingStatusChange.promo.name}” will stop appearing to visitors until it is resumed.`}
      confirmLabel={pendingStatusChange.action}
      icon={pendingStatusChange.promo.enabled ? Play : Pause}
      onCancel={() => setPendingStatusChange(null)}
      onConfirm={confirmStatusChange}
    />
  );

  if (editorState) {
    const Editor = editorState.placement === 'top-bar' ? AnnouncementBarEditor : PromoEditorView;
    return (
      <>
        <Editor
          key={editorState.promo?.id || editorState.placement}
          initialPromo={editorState.promo}
          discountOptions={{ ...discountOptions, retry: () => setDiscountRefresh((current) => current + 1) }}
          darkMode={darkMode}
          saving={promotionsSaving}
          saveError={errorMessage}
          onCancel={() => { setErrorMessage(''); setEditorState(null); }}
          onSave={requestEditorSave}
        />
        {statusConfirmation}
      </>
    );
  }

  return (
    <section aria-labelledby="promotions-heading" className="mx-auto max-w-6xl space-y-5">
      <header>
        <ApexPanelPageHeading id="promotions-heading" className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">Promotions</ApexPanelPageHeading>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">Manage website offers and announcement bars.</p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Promotion type" className={promotionPanel + ' inline-flex flex-wrap gap-1 p-1'}>
          {[
            { id: 'campaigns', label: 'Campaigns', Icon: Megaphone },
            { id: 'announcements', label: 'Announcement bars', Icon: PanelTop },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={group === id ? 'true' : undefined}
              onClick={() => {
                if (id === group) return;
                setGroup(id);
                resetFilters();
                setPreviewPromoId(null);
              }}
              className="flex min-h-9 cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-cyan-600 aria-current:bg-cyan-50 aria-current:text-cyan-800 sm:px-3.5 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:aria-current:bg-cyan-400/10 dark:aria-current:text-cyan-200"
            >
              <Icon aria-hidden="true" className="size-4" />
              {label}
            </button>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <RecycleBinToggle active={showDeleted} disabled={promotionsSaving} onClick={() => {
            resetFilters();
            setPreviewPromoId(null);
            setShowDeleted(!showDeleted);
            if (!showDeleted) bin.reload();
          }} />
          {!showDeleted && <button type="button" onClick={() => openEditor(newPlacement)} disabled={!promotionsAvailable || promotionsSaving} className={promotionPrimary}>
            <Plus aria-hidden="true" className="size-4" />
            {createLabel}
          </button>}
        </div>
      </div>

      {(statusMessage || errorMessage) && (
        <p role={errorMessage ? 'alert' : 'status'} className={'rounded-xl border px-4 py-3 text-sm ' + (errorMessage
          ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300')}>
          {errorMessage || statusMessage}
        </p>
      )}

      <div className={promotionPanel}>
        {groupPromotions.length > 0 && (
          <div className="flex flex-wrap gap-2 border-b border-slate-200 p-3 sm:p-4 dark:border-zinc-800">
            <label className="relative w-full sm:mr-auto sm:w-64">
              <Search aria-hidden="true" className="pointer-events-none absolute top-3 left-3 size-4 text-slate-400" />
              <input
                type="search"
                aria-label={isAnnouncements ? 'Search announcement bars' : 'Search campaigns'}
                placeholder={isAnnouncements ? 'Search announcement bars' : 'Search campaigns'}
                value={query}
                onChange={(event) => { setQuery(event.target.value); setPreviewPromoId(null); }}
                className={promotionInput + ' pl-9'}
              />
            </label>
            <select aria-label="Filter by status" value={filterStatus} onChange={(event) => { setFilterStatus(event.target.value); setPreviewPromoId(null); }} className={promotionInput + ' w-auto!'}>
              <option value="all">Any status</option>
              <option value="enabled">Enabled</option>
              <option value="paused">Paused</option>
            </select>
            {usedCountries.length > 0 && (
              <select aria-label="Filter by country" value={country} onChange={(event) => { setFilterCountry(event.target.value); setPreviewPromoId(null); }} className={promotionInput + ' w-auto! max-w-full'}>
                <option value="all">Any country</option>
                <option value="global">Worldwide only</option>
                {usedCountries.map((code) => <option key={code} value={code}>{countryNames.get(code) || code}</option>)}
              </select>
            )}
          </div>
        )}

        {!!visiblePromotions.length && (
          <ul aria-label={isAnnouncements ? 'Announcement bars' : 'Campaigns'} className="divide-y divide-slate-200 dark:divide-zinc-800">
            {visiblePromotions.map((promo) => {
              const previewOpen = previewPromoId === promo.id;
              const showOverlay = ['popup-modal', 'floating-card'].includes(promo.placement);
              const PlacementIcon = isAnnouncements ? PanelTop : Megaphone;
              const linkedDiscount = discountById.get(promo.discountId);
              const discountCode = SYSTEM_DISCOUNTS[linkedDiscount?.system_key]?.name ?? (linkedDiscount?.code || promo.discount?.code);
              return (
                <li key={promo.id} className="px-3 py-4 sm:px-4">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                    <div className="flex min-w-0 grow basis-56 items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-400/10 dark:text-cyan-300">
                        <PlacementIcon aria-hidden="true" className="size-4.5" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-sm font-semibold break-words text-slate-950 dark:text-white">{promo.name}</h2>
                        <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-zinc-400" title={countryLabel(promo)}>
                          {isAnnouncements ? countryLabel(promo) : [placementLabels[promo.placement], countryLabel(promo)].filter(Boolean).join(' · ')}
                        </p>
                        {promo.discountId && (
                          <p className="mt-0.5 truncate text-xs text-cyan-800 dark:text-cyan-300" title={discountCode}>
                            {canSeeDiscounts && linkedDiscount ? <Link className="inline-flex max-w-full items-center gap-1 font-semibold hover:underline"
                              to={`?view=discounts&coupon=${linkedDiscount.id}&promotion=${encodeURIComponent(promo.id)}`}
                              aria-label={`View discount redemptions for ${promo.name}`} title={`View uses of ${discountCode}`}>
                              <span className="truncate">Discount {discountCode}</span><ArrowUpRight aria-hidden="true" className="size-3 shrink-0 sm:hidden" /><span className="hidden shrink-0 sm:inline">· View uses</span>
                            </Link>
                              : discountCode ? `Discount ${discountCode}` : 'Linked discount'}
                          </p>
                        )}
                      </div>
                    </div>
                    <span title={showDeleted ? 'Status when deleted' : undefined} className={'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ' + (promo.enabled
                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300')}>
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                      {promo.enabled ? 'Enabled' : 'Paused'}
                    </span>
                    <PromotionActions
                      promo={promo}
                      saving={promotionsSaving}
                      previewOpen={previewOpen}
                      onEdit={() => openEditor(promo.placement, promo)}
                      onPreview={() => setPreviewPromoId(previewOpen ? null : promo.id)}
                      onToggleEnabled={() => {
                        if (!promo.enabled && !isAnnouncements && !promo.discountId) {
                          openEditor(promo.placement, promo);
                          setErrorMessage('Choose a linked discount before resuming this promotion.');
                          return;
                        }
                        setPendingStatusChange({
                          promo: { ...promo, enabled: !promo.enabled },
                          action: promo.enabled ? 'Pause' : 'Resume',
                        });
                      }}
                      onDelete={() => setPendingDeletePromo(promo)}
                      onRestore={showDeleted ? () => bin.requestRestore(promo) : undefined}
                      onPurge={showDeleted ? () => bin.requestPurge(promo) : undefined}
                    />
                  </div>
                  {previewOpen && (
                    <div className={showOverlay ? undefined : 'mt-4 border-t border-slate-200 pt-4 dark:border-zinc-800'}>
                      <PromotionPreview promo={linkedDiscount ? { ...promo, discount: linkedDiscount } : promo} onClose={() => setPreviewPromoId(null)} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {listLoading && !visiblePromotions.length && <ListRowsSkeleton label="Loading promotions" />}
        {!listLoading && !visiblePromotions.length && (
          <div className="grid justify-items-center gap-3 px-4 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-300">
              {isAnnouncements ? <PanelTop aria-hidden="true" className="size-5" /> : <Megaphone aria-hidden="true" className="size-5" />}
            </span>
            <h2 className="text-sm font-semibold text-slate-950 dark:text-white" role={listError ? 'alert' : undefined}>
              {listError ? 'Promotions could not be loaded.'
                : groupPromotions.length ? 'No results match your filters'
                  : isAnnouncements ? 'No announcement bars yet' : 'No campaigns yet'}
            </h2>
            {showDeleted && listError && <button type="button" onClick={bin.reload} className={promotionSecondary}>Retry</button>}
            {groupPromotions.length > 0 && <button type="button" onClick={resetFilters} className={promotionSecondary}>Clear filters</button>}
          </div>
        )}
      </div>

      {statusConfirmation}
      <ConfirmDeleteModal
        open={Boolean(pendingDeletePromo)}
        title={pendingDeletePromo?.placement === 'top-bar' ? 'Delete announcement bar?' : 'Delete promotion?'}
        message="This item will stop appearing to visitors and move to the Recycle Bin."
        confirmLabel="Move to Recycle Bin"
        itemLabel={pendingDeletePromo?.name || ''}
        darkMode={darkMode}
        busy={promotionsSaving}
        onCancel={() => setPendingDeletePromo(null)}
        onConfirm={async () => {
          if (!pendingDeletePromo) return;
          const deleted = await persistPromotionsList(
            promotions.filter((item) => item.id !== pendingDeletePromo.id),
            'Moved “' + pendingDeletePromo.name + '” to the Recycle Bin.',
            'deleted',
          );
          if (deleted) setPendingDeletePromo(null);
        }}
      />
      <RecycleBinConfirmation bin={bin} restoreMessage="This item will return paused. Review its schedule and discount before resuming it." />
    </section>
  );
}
