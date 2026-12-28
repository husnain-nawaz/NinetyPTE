import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APEX_PANEL_PATH } from '../../backend/shared/apexPanel.js';
import { ACTIVE_SIDEBAR_BANNER_LIMIT, SIDEBAR_BANNER_LIBRARY_LIMIT, sidebarBannerMediaUrl } from '../../backend/shared/sidebarBanners.js';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { ListRowsSkeleton, LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import { notify } from '../../frontend/src/notifications';
import { usePromotions } from '../../frontend/src/promotions';
import { matchesPromoDiscount, matchesPromoSchedule } from '../../frontend/src/promotions/promoPresets';
import { SidebarBannerCover } from '../../PTEDashboard/shared/home/DashboardSidebarBanners';
import { DashboardVideoPlayback } from '../../PTEDashboard/shared/videos/DashboardVideos';
import { apiRequest } from '../services/adminApiRequest';
import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { promotionInput, promotionPanel, promotionPrimary, promotionSecondary } from './promotions/PromotionEditorLayout';
import SidebarBannerEditor, { newSidebarBanner, sidebarTrackLabels } from './SidebarBannerEditor';

const editorEndpoint = '/api/ui-control/sidebar-banners/editor';
const tabs = [['lineup', 'Banner lineup'], ['videos', 'YouTube & videos'], ['promotions', 'Promotions'], ['custom', 'Custom banner']];
const typeLabels = { image: 'Custom banner', video: 'Video', promotion: 'Promotion' };
const iconButton = `${promotionSecondary} min-h-11 min-w-11 px-2`;

function campaignStatus(promotion) {
  if (!promotion.enabled) return 'Paused';
  if (promotion.audience === 'guests') return 'Guests only';
  if (!matchesPromoSchedule(promotion)) return Date.parse(promotion.startsAt) > Date.now() ? 'Scheduled' : 'Outside schedule';
  if (!matchesPromoDiscount(promotion)) return 'Discount unavailable';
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
  const { promotions, promotionsLoading, promotionsAvailable, refreshWebsitePromotions } = usePromotions();
  const [content, setContent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(requestedVideoId ? 'videos' : 'lineup');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState(null);
  const [preview, setPreview] = useState(null);
  const [removal, setRemoval] = useState(null);
  const previewRef = useRef(null);
  const openedRequested = useRef(false);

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
  const activeCount = banners.filter(({ active }) => active).length;
  const full = activeCount >= ACTIVE_SIDEBAR_BANNER_LIMIT;
  const busy = saving || loading;
  const canAdd = !busy && content && banners.length < SIDEBAR_BANNER_LIBRARY_LIMIT;
  const search = query.trim().toLowerCase();
  const matches = (...values) => values.some((value) => value?.toLowerCase().includes(search));
  const byId = new Map(banners.map((entry) => [entry.id, entry]));
  const activeRanks = new Map(banners.filter(({ active }) => active).map(({ id }, index) => [id, index + 1]));
  const videoById = new Map(videos.map((video) => [video.id, video]));
  const promotionById = new Map(promotions.map((promotion) => [promotion.id, promotion]));
  const sourceOf = (entry) => entry?.type === 'promotion' ? promotionById.get(entry.sourceId) : videoById.get(entry?.sourceId);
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

  async function save(next, message, savedDraft = null) {
    if (!content || busy) return;
    setSaving(true);
    setError('');
    try {
      const data = await apiRequest(editorEndpoint, {
        method: 'PUT', body: JSON.stringify({ banners: next, revision: content.revision }),
      });
      setContent({ ...content, ...data });
      if (savedDraft) {
        switchTab('lineup');
        setPreview(savedDraft.id ? savedDraft : data.banners[0]);
      }
      setRemoval(null);
      notify.success(message);
    } catch (failure) {
      setError(failure.message || 'Could not save sidebar banners.');
    } finally {
      setSaving(false);
    }
  }

  function move(index, step) {
    const next = [...banners];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    save(next, 'Banner order saved.');
  }

  const sourceType = tab === 'videos' ? 'video' : 'promotion';
  const sources = tab === 'videos' ? videos.filter((entry) => matches(entry.title, sidebarTrackLabels[entry.track])) :
    promotions.filter((entry) => matches(entry.name, entry.headlineHighlight, campaignStatus(entry)));
  const sourcesLoading = tab === 'videos' ? loading && !content : promotionsLoading && !promotionsAvailable;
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
    {error && !draft && !removal && <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
      <p className="text-rose-700 dark:text-rose-300">{error}</p>
      <button type="button" disabled={busy} className={promotionSecondary} onClick={() => {
        setError(''); setLoading(true); setRetry((value) => value + 1);
      }}>Reload</button>
    </div>}
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,22rem)]">
      {draft ? <SidebarBannerEditor key={draft.id || `${draft.type}:${draft.sourceId}`} draft={draft} source={source} saving={saving} error={error}
        sourceHref={canManageVideos && draft.type === 'video' && source ? `${APEX_PANEL_PATH}?view=dashboard-content&video=${encodeURIComponent(source.id)}` : ''}
        canActivate={!full || Boolean(byId.get(draft.id)?.active)} onChange={(change) => setDraft((previous) => ({ ...previous, ...change }))}
        onBack={backToList}
        onSave={(banner) => save(banner.id ? banners.map((entry) => entry.id === banner.id ? banner : entry) : [...banners, banner], 'Banner saved.', banner)} /> :
        tab === 'lineup' ? <div className={`${promotionPanel} p-4`} aria-busy={loading}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold">Display order</h2>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search lineup"
              aria-label="Search banner lineup" className={`${promotionInput} sm:w-56`} />
          </div>
          {loading && !content && <ListRowsSkeleton label="Loading sidebar banners" count={3} className="mt-3" />}
          <ol className="mt-2 divide-y divide-slate-100 dark:divide-zinc-800">
            {banners.map((entry, index) => {
              if (!matches(entry.title, typeLabels[entry.type], sidebarTrackLabels[entry.track ?? 'both'])) return null;
              const unavailable = entry.sourceId && !sourceOf(entry);
              return <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-bold tabular-nums dark:bg-zinc-800"
                    aria-label={entry.active ? `Active position ${activeRanks.get(entry.id)}` : 'Inactive'}>{activeRanks.get(entry.id) ?? '—'}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold wrap-anywhere">{entry.title}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
                      {typeLabels[entry.type]} · {sidebarTrackLabels[entry.track ?? 'both']} · {entry.active ? 'Active' : 'Inactive'}
                      {unavailable ? ' · Source unavailable' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" aria-label={`Move ${entry.title} up`} title="Move up" className={iconButton} disabled={busy || index === 0} onClick={() => move(index, -1)}><ArrowUp aria-hidden="true" className="size-4" /></button>
                  <button type="button" aria-label={`Move ${entry.title} down`} title="Move down" className={iconButton} disabled={busy || index === banners.length - 1} onClick={() => move(index, 1)}><ArrowDown aria-hidden="true" className="size-4" /></button>
                  <button type="button" aria-label={`Preview ${entry.title}`} title="Preview" className={iconButton} onClick={() => showPreview(entry)}><Eye aria-hidden="true" className="size-4" /></button>
                  <button type="button" aria-label={`Edit ${entry.title}`} title="Edit" className={iconButton} disabled={busy} onClick={() => openEditor(entry)}><Pencil aria-hidden="true" className="size-4" /></button>
                  <button type="button" aria-label={`${entry.active ? 'Deactivate' : 'Activate'} ${entry.title}`} className={promotionSecondary}
                    disabled={busy || (!entry.active && (full || unavailable))} onClick={() => save(banners.map((item) =>
                      item.id === entry.id ? { ...item, active: !item.active } : item), entry.active ? 'Banner deactivated.' : 'Banner activated.')}>
                    {entry.active ? 'Deactivate' : 'Activate'}
                  </button>
                  <button type="button" aria-label={`Remove ${entry.title}`} className={`${promotionSecondary} text-rose-700 dark:text-rose-300`}
                    disabled={busy} onClick={() => { setError(''); setRemoval(entry); }}><Trash2 aria-hidden="true" className="size-4" />Remove</button>
                </div>
              </li>;
            })}
          </ol>
          {!loading && content && !banners.some((entry) => matches(entry.title, typeLabels[entry.type], sidebarTrackLabels[entry.track ?? 'both'])) &&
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
          {tab === 'promotions' && !promotionsLoading && !promotionsAvailable &&
            <button type="button" className={promotionSecondary} onClick={() => refreshWebsitePromotions({ force: true })}>Retry loading promotions</button>}
          <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
            {sources.map((entry) => {
              const existing = linkedBySource.get(entry.id);
              const candidate = existing ?? newSidebarBanner(sourceType, entry);
              return <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold wrap-anywhere">{candidate.title}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">{tab === 'videos' ? sidebarTrackLabels[entry.track] : campaignStatus(entry)}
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
          {!sourcesLoading && !sources.length && (tab === 'videos' ? Boolean(content) : promotionsAvailable) &&
            <p className="py-3 text-sm text-slate-500 dark:text-zinc-400">{search ? 'No sources match your search.' :
              tab === 'videos' ? 'Publish a guide in Videos or add a video URL here.' : 'No promotion campaigns yet.'}</p>}
          {tab === 'videos' && canManageVideos && <Link to="?view=dashboard-content" className={promotionSecondary}>Manage video guides</Link>}
        </div>}
      <div ref={previewRef} tabIndex={-1} className="min-w-0 xl:sticky xl:top-0 xl:self-start">
        <BannerPreview key={`${chosen?.id || chosen?.sourceId}:${chosen?.type}:${chosen?.url}`} banner={chosen} source={source} />
      </div>
    </div>
    {removal && <ConfirmDeleteModal native open title="Remove sidebar banner" itemLabel={removal.title}
      message="Remove this banner from the sidebar lineup?" confirmLabel="Remove banner" busyLabel="Removing…" busy={saving} error={error}
      onCancel={() => setRemoval(null)}
      onConfirm={() => save(banners.filter((entry) => entry.id !== removal.id), 'Banner removed.')} />}
  </section>;
}
