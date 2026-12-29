import { useEffect, useId, useRef, useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APEX_PANEL_PATH } from '../../backend/shared/apexPanel.js';
import { mergeOrderedSubset } from '../../backend/shared/mergeOrderedSubset.js';
import { ACTIVE_SIDEBAR_BANNER_LIMIT, SIDEBAR_BANNER_LIBRARY_LIMIT, sidebarBannerMediaUrl } from '../../backend/shared/sidebarBanners.js';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { ListRowsSkeleton, LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import { notify } from '../../frontend/src/notifications';
import { matchesPromoSchedule, promotionDiscountLabel } from '../../frontend/src/promotions/promoPresets';
import { SidebarBannerCover } from '../../PTEDashboard/shared/home/DashboardSidebarBanners';
import { DashboardVideoPlayback } from '../../PTEDashboard/shared/videos/DashboardVideos';
import { apiRequest } from '../services/adminApiRequest';
import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { promotionInput, promotionPanel, promotionPrimary, promotionSecondary } from './promotions/PromotionEditorLayout';
import SidebarBannerEditor, { newSidebarBanner, sidebarTrackLabels } from './SidebarBannerEditor';
import { useRowReorder } from './useRowReorder';

const editorEndpoint = '/api/ui-control/sidebar-banners/editor';
const tabs = [['lineup', 'Banner lineup'], ['videos', 'YouTube & videos'], ['promotions', 'Promotions'], ['custom', 'Custom banner']];
const typeLabels = { image: 'Custom banner', video: 'Video', promotion: 'Promotion' };
const iconButton = `${promotionSecondary} min-h-11 min-w-11 px-2`;
const bannerActions = {
  save: {
    title: 'Save banner?', confirmLabel: 'Save banner', busyLabel: 'Saving…', confirmIcon: Save, primary: true,
    notice: 'Banner saved.',
  },
  activate: {
    title: 'Activate banner?', confirmLabel: 'Activate banner', busyLabel: 'Activating…', confirmIcon: Eye, primary: true,
    message: 'This banner will appear on eligible student dashboards.', notice: 'Banner activated.',
  },
  deactivate: {
    title: 'Deactivate banner?', confirmLabel: 'Deactivate banner', busyLabel: 'Deactivating…', confirmIcon: EyeOff, primary: true,
    message: 'This banner will be hidden from student dashboards.', notice: 'Banner deactivated.',
  },
  delete: {
    title: 'Delete banner?', confirmLabel: 'Delete banner', busyLabel: 'Deleting…',
    message: 'This permanently deletes the banner from the lineup.', notice: 'Banner deleted.',
  },
};

function campaignStatus(promotion) {
  if (!promotion.discount) return 'Active discount required';
  if (!promotion.enabled) return 'Paused';
  if (!matchesPromoSchedule(promotion)) return Date.parse(promotion.startsAt) > Date.now() ? 'Scheduled' : 'Outside schedule';
  return promotion.countryScope === 'specific' ? 'Regional audience' : 'Available';
}

function BannerPreview({ banner, source }) {
  const [playing, setPlaying] = useState(false);
  const video = banner?.type === 'video';
  const campaign = banner?.type === 'promotion';
  const display = banner && {
    ...banner,
    url: video && banner.sourceId ? source?.url ?? '' : sidebarBannerMediaUrl(banner.type, banner.url),
    thumbnailUrl: sidebarBannerMediaUrl('image', banner.thumbnailUrl) || (video ? source?.thumbnailUrl : '') || '',
  };
  const ready = display && (video ? display.url : campaign ? source : display.url || display.destination?.trim());
  return <aside className={`${promotionPanel} space-y-3 p-4`} aria-label="Student sidebar preview">
    <h2 className="text-sm font-bold">Student sidebar preview</h2>
    {banner && <p className="text-sm font-semibold wrap-anywhere">{banner.title || 'Untitled banner'}</p>}
    {ready ? playing && video ? <>
      <DashboardVideoPlayback video={display} />
      <button type="button" onClick={() => setPlaying(false)} className={promotionSecondary}>Show banner cover</button>
    </> : <SidebarBannerCover banner={display} promotion={campaign ? source : undefined} onPlay={() => setPlaying(true)} /> :
      <div className="grid aspect-[2.75] place-items-center rounded-xl bg-slate-100 p-3 text-center text-sm text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
        {banner?.sourceId && !source ? 'Source unavailable' : 'Select a banner or source to preview.'}
      </div>}
    {campaign && source && <p className="text-xs text-slate-600 dark:text-zinc-300">{campaignStatus(source)}</p>}
  </aside>;
}

export default function SidebarBannersPanel({ canManagePromotions, canManageVideos, requestedVideoId }) {
  const [content, setContent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(requestedVideoId ? 'videos' : 'lineup');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState(null);
  const [preview, setPreview] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const previewRef = useRef(null);
  const lineupRef = useRef(null);
  const openedRequested = useRef(false);
  const saveInFlight = useRef(false);
  const reorderHelp = useId();

  useEffect(() => {
    const request = new AbortController();
    apiRequest(editorEndpoint, { signal: request.signal }).then((data) => {
      if (request.signal.aborted) return;
      setContent(data);
      if (requestedVideoId && !openedRequested.current) {
        openedRequested.current = true;
        const video = data.videos.find(({ id }) => id === requestedVideoId);
        const placement = data.banners.find(({ type, sourceId }) => type === 'video' && sourceId === requestedVideoId);
        if (placement) setDraft({ ...newSidebarBanner('video'), ...placement });
        else if (video && data.banners.length < SIDEBAR_BANNER_LIBRARY_LIMIT) setDraft(newSidebarBanner('video', video));
        else setError(video ? 'The sidebar library is full.' : 'Publish this video in Videos before adding it to the sidebar.');
      }
    }, (failure) => {
      if (!request.signal.aborted) setError(failure.message || 'Could not load sidebar banners.');
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [retry, requestedVideoId]);

  const banners = content?.banners ?? [];
  const videos = content?.videos ?? [];
  const promotions = content?.promotions ?? [];
  const activeCount = banners.filter(({ active }) => active).length;
  const full = activeCount >= ACTIVE_SIDEBAR_BANNER_LIMIT;
  const busy = saving || loading;
  const canAdd = !busy && content && banners.length < SIDEBAR_BANNER_LIBRARY_LIMIT;
  const search = query.trim().toLowerCase();
  const matches = (...values) => values.some((value) => value?.toLowerCase().includes(search));
  const visible = banners.filter((entry) => matches(entry.title, typeLabels[entry.type], sidebarTrackLabels[entry.track ?? 'both']));
  const byId = new Map(banners.map((entry) => [entry.id, entry]));
  const rowsDraggable = tab === 'lineup' && visible.length > 1 && !busy && !draft && !confirmation;
  const reorderRow = useRowReorder(visible, reorderBanners, {
    listRef: lineupRef, enabled: rowsDraggable, scope: visible.map(({ id }) => id).join(','),
  });
  const activeRanks = new Map(banners.filter(({ active }) => active).map(({ id }, index) => [id, index + 1]));
  const videoById = new Map(videos.map((video) => [video.id, video]));
  const promotionById = new Map(promotions.map((promotion) => [promotion.id, promotion]));
  const sourceOf = (entry) => entry?.type === 'promotion' ? promotionById.get(entry.sourceId) : videoById.get(entry?.sourceId);
  const canShowPromotion = (entry) => {
    const campaign = sourceOf(entry);
    return Boolean(campaign?.enabled && campaign.discount);
  };
  const chosen = draft ?? (preview?.id ? byId.get(preview.id) : preview) ?? banners.find(({ active }) => active) ?? banners[0];
  const source = sourceOf(chosen);

  function switchTab(next) {
    setTab(next);
    setQuery('');
    setError('');
    setPreview(null);
    setDraft(next === 'custom' ? newSidebarBanner('image') : null);
  }

  function openEditor(banner) {
    setError('');
    setDraft({ ...newSidebarBanner(banner.type), ...banner });
  }

  function backToList() {
    if (tab === 'custom') switchTab('lineup');
    else {
      setError('');
      setDraft(null);
    }
  }

  function showPreview(banner) {
    setPreview(banner);
    previewRef.current?.scrollIntoView({ block: 'nearest' });
    previewRef.current?.focus({ preventScroll: true });
  }

  async function save(next, message, { banner, optimistic = false } = {}) {
    if (!content || loading || saveInFlight.current) return;
    saveInFlight.current = true;
    setSaving(true);
    setError('');
    if (optimistic) setContent({ ...content, banners: next });
    try {
      const data = await apiRequest(editorEndpoint, {
        method: 'PUT', body: JSON.stringify({ banners: next, revision: content.revision }),
      });
      setContent({ ...content, ...data });
      if (banner) {
        switchTab('lineup');
        setPreview(banner.id ? banner : data.banners.at(-1));
      }
      setConfirmation(null);
      notify.success(message);
    } catch (failure) {
      if (optimistic) setContent(content);
      setError(failure.message || 'Could not save sidebar banners.');
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }

  function reorderBanners(ordered) {
    const nextOrder = mergeOrderedSubset([...byId.keys()], ordered.map(({ id }) => id));
    if (nextOrder) save(nextOrder.map((id) => byId.get(id)), 'Banner order saved.', { optimistic: true });
  }

  function requestAction(kind, banner) {
    setError('');
    setConfirmation({ kind, banner });
  }

  function confirmAction() {
    const { kind, banner } = confirmation;
    const { notice } = bannerActions[kind];
    if (kind === 'save') {
      const next = banner.id ? banners.map((entry) => entry.id === banner.id ? banner : entry) : [...banners, banner];
      save(next, notice, { banner });
    } else if (kind === 'delete') {
      save(banners.filter(({ id }) => id !== banner.id), notice);
    } else {
      save(banners.map((entry) => entry.id === banner.id ? { ...entry, active: kind === 'activate' } : entry), notice);
    }
  }

  const sourceType = tab === 'videos' ? 'video' : 'promotion';
  const sources = tab === 'videos' ? videos.filter((entry) => matches(entry.title, sidebarTrackLabels[entry.track])) :
    promotions.filter((entry) => entry.discount && matches(entry.name, entry.headlineHighlight, campaignStatus(entry)));
  const sourcesLoading = loading && !content;
  const linkedBySource = new Map(banners.filter(({ type, sourceId }) => type === sourceType && sourceId).map((entry) => [entry.sourceId, entry]));

  return <section aria-labelledby="sidebar-banners-heading" className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <ApexPanelPageHeading id="sidebar-banners-heading" className="text-2xl font-bold sm:text-3xl">SideBar Banners</ApexPanelPageHeading>
        <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
          <span className="inline-block min-w-5 tabular-nums"><LoadingNumber loading={loading && !content} value={content ? activeCount : null} /></span>
          {' / '}{ACTIVE_SIDEBAR_BANNER_LIMIT} active banners
        </p>
      </div>
      <button type="button" disabled={!canAdd} onClick={() => switchTab('videos')} className={promotionPrimary}>
        <Plus aria-hidden="true" className="size-4" />Add banner
      </button>
    </div>
    <nav aria-label="Sidebar banner workspace" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-zinc-800">
      {tabs.map(([key, label]) => <button key={key} type="button" aria-current={key === tab ? 'page' : undefined}
        className={key === tab ? promotionPrimary : promotionSecondary} disabled={saving || (key === 'custom' && !canAdd)}
        onClick={() => switchTab(key)}>{label}</button>)}
    </nav>
    {error && !draft && !confirmation && <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
      <p className="text-rose-700 dark:text-rose-300">{error}</p>
      <button type="button" disabled={busy} className={promotionSecondary} onClick={() => {
        setError(''); setLoading(true); setRetry((value) => value + 1);
      }}>Reload</button>
    </div>}
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,22rem)]">
      {draft ? <SidebarBannerEditor key={draft.id || `${draft.type}:${draft.sourceId}`} draft={draft} source={source} saving={saving} error={confirmation ? '' : error}
        sourceHref={draft.type === 'promotion' && canManagePromotions ? `${APEX_PANEL_PATH}?view=promotions`
          : canManageVideos && draft.type === 'video' && source ? `${APEX_PANEL_PATH}?view=dashboard-content&video=${encodeURIComponent(source.id)}` : ''}
        activationBlock={draft.type === 'promotion' && !canShowPromotion(draft) ? 'Enable the campaign and link an active discount in Promotions.'
          : full && !byId.get(draft.id)?.active ? 'Deactivate a banner to free up a slot.' : ''}
        discountLabel={draft.type === 'promotion' ? promotionDiscountLabel(source?.discount) : ''}
        onChange={(change) => setDraft((previous) => ({ ...previous, ...change }))}
        onBack={backToList}
        onSave={(banner) => requestAction('save', banner)} /> :
        tab === 'lineup' ? <div className={`${promotionPanel} @container p-4`} aria-busy={busy}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold">Display order</h2>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search lineup"
              aria-label="Search banner lineup" className={`${promotionInput} sm:w-56`} />
          </div>
          {loading && !content && <ListRowsSkeleton label="Loading sidebar banners" count={3} className="mt-3" />}
          {visible.length > 1 && <p id={reorderHelp} className="mt-3 text-xs text-slate-600 dark:text-zinc-300">
            <span className="pointer-coarse:hidden">Drag a banner row to change its display order.</span>
            <span className="hidden pointer-coarse:inline">Touch and hold a banner row, then drag to reorder.</span>
            <span className="sr-only"> Use Alt and the up or down arrow keys to move a focused row.</span>
          </p>}
          <ol ref={lineupRef} className="mt-2 divide-y divide-slate-100 dark:divide-zinc-800">
            {visible.map((entry, index) => {
              const unavailable = entry.type === 'promotion' ? !canShowPromotion(entry) : entry.sourceId && !sourceOf(entry);
              const action = entry.active ? 'Deactivate' : 'Activate';
              return <li key={entry.id} tabIndex={visible.length > 1 ? -1 : undefined} {...reorderRow(index)} aria-describedby={rowsDraggable ? reorderHelp : undefined}
                className="grid grid-cols-[minmax(0,1fr)] items-center gap-3 px-1 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary data-[row-draggable=true]:cursor-grab data-[row-draggable=true]:select-none data-[row-dragging=true]:cursor-grabbing data-[row-dragging=true]:opacity-60 data-[drop-target=true]:bg-theme-primary/10 data-[drop-target=true]:ring-1 data-[drop-target=true]:ring-inset data-[drop-target=true]:ring-theme-primary @min-[35rem]:grid-cols-[minmax(0,1fr)_auto]">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-bold tabular-nums dark:bg-zinc-800"
                    aria-label={entry.active ? `Active position ${activeRanks.get(entry.id)}` : 'Inactive'}>{activeRanks.get(entry.id) ?? '—'}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold wrap-anywhere">{entry.title}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
                      {typeLabels[entry.type]} · {sidebarTrackLabels[entry.track ?? 'both']} · {entry.active ? (unavailable ? 'Hidden' : 'Active') : 'Inactive'}
                      {unavailable ? ` · ${entry.type === 'promotion' ? 'Campaign or discount unavailable' : 'Source unavailable'}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 pl-12 @min-[35rem]:pl-0">
                  <button type="button" aria-label={`Preview ${entry.title}`} title="Preview" className={iconButton} onClick={() => showPreview(entry)}><Eye aria-hidden="true" className="size-4" /></button>
                  <button type="button" aria-label={`Edit ${entry.title}`} title="Edit" className={iconButton} disabled={busy} onClick={() => openEditor(entry)}><Pencil aria-hidden="true" className="size-4" /></button>
                  <button type="button" aria-haspopup="dialog" aria-label={`${action} ${entry.title}`} className={`${promotionSecondary} min-h-11`}
                    disabled={busy || (!entry.active && (full || unavailable))} onClick={() => requestAction(entry.active ? 'deactivate' : 'activate', entry)}>
                    {action}
                  </button>
                  <button type="button" aria-haspopup="dialog" aria-label={`Delete ${entry.title}`} data-apex-action="delete"
                    className={`${promotionSecondary} min-h-11 text-rose-700 dark:text-rose-300`} disabled={busy}
                    onClick={() => requestAction('delete', entry)}><Trash2 aria-hidden="true" className="size-4" />Delete</button>
                </div>
              </li>;
            })}
          </ol>
          {!loading && content && !visible.length &&
            <p className="py-5 text-sm text-slate-500 dark:text-zinc-400">{search ? 'No banners match your search.' : 'Add a video, promotion, or custom banner to the lineup.'}</p>}
        </div> : <div className={`${promotionPanel} space-y-3 p-4`} aria-busy={sourcesLoading}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold">{tab === 'videos' ? 'Published videos' : 'Promotion campaigns'}</h2>
            {tab === 'videos' && <button type="button" className={promotionPrimary} disabled={!canAdd}
              onClick={() => openEditor(newSidebarBanner('video'))}><Plus aria-hidden="true" className="size-4" />Add video URL</button>}
            {tab === 'promotions' && canManagePromotions && <Link to="?view=promotions" className={promotionSecondary}>Manage promotions</Link>}
          </div>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} className={promotionInput}
            placeholder={tab === 'videos' ? 'Search published videos' : 'Search campaigns'} aria-label={tab === 'videos' ? 'Search published videos' : 'Search campaigns'} />
          {sourcesLoading && <ListRowsSkeleton label="Loading banner sources" count={3} />}
          <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
            {sources.map((entry) => {
              const existing = linkedBySource.get(entry.id);
              const candidate = existing ?? newSidebarBanner(sourceType, entry);
              return <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold wrap-anywhere">{candidate.title}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">{tab === 'videos' ? sidebarTrackLabels[entry.track] : `${promotionDiscountLabel(entry.discount)} · ${campaignStatus(entry)}`}
                    {existing ? ` · ${existing.active ? 'Active' : 'Inactive'} in lineup` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" aria-label={`Preview ${candidate.title}`} title="Preview" className={iconButton} onClick={() => showPreview(candidate)}><Eye aria-hidden="true" className="size-4" /></button>
                  <button type="button" className={promotionSecondary} disabled={busy || (!existing && !canAdd)}
                    aria-label={`${existing ? 'Edit placement for' : 'Add to lineup'} ${candidate.title}`} onClick={() => openEditor(candidate)}>
                    {existing ? 'Edit placement' : 'Add to lineup'}
                  </button>
                </div>
              </li>;
            })}
          </ul>
          {!sourcesLoading && !sources.length && content &&
            <p className="py-3 text-sm text-slate-500 dark:text-zinc-400">{search ? 'No sources match your search.' :
              tab === 'videos' ? 'Publish a guide in Videos or add a video URL here.' : 'Link an active discount to a campaign in Promotions.'}</p>}
          {tab === 'videos' && canManageVideos && <Link to="?view=dashboard-content" className={promotionSecondary}>Manage video guides</Link>}
        </div>}
      <div ref={previewRef} tabIndex={-1} className="min-w-0 xl:sticky xl:top-0 xl:self-start">
        <BannerPreview key={`${chosen?.id || chosen?.sourceId}:${chosen?.type}:${chosen?.url}`} banner={chosen} source={source} />
      </div>
    </div>
    {confirmation && <ConfirmDeleteModal native open {...bannerActions[confirmation.kind]} itemLabel={confirmation.banner.title}
      message={confirmation.kind === 'save' ? (confirmation.banner.active
        ? 'Save this banner and show it on eligible student dashboards.'
        : 'Save this banner as inactive in the lineup.') : bannerActions[confirmation.kind].message}
      busy={saving} error={error} onCancel={() => setConfirmation(null)} onConfirm={confirmAction} />}
  </section>;
}
