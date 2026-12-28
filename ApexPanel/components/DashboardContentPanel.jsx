import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, Image, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APEX_PANEL_PATH } from '../../backend/shared/apexPanel.js';
import {
  DASHBOARD_SOCIALS, DASHBOARD_TRACKS, DASHBOARD_VIDEO_LIMIT, DASHBOARD_VIDEO_PLACEMENTS,
  DASHBOARD_VIDEO_TRACK_LABELS, dashboardVideoPlacements, dashboardVideoSource,
} from '../../backend/shared/dashboardContent.js';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { ListRowsSkeleton, LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import { notify } from '../../frontend/src/notifications';
import { readDashboardContentEditor, saveDashboardContentEditor } from '../../PTEDashboard/shared/home/dashboardHomeApi';
import { DashboardVideoPlayback, VideoCover } from '../../PTEDashboard/shared/videos/DashboardVideos';
import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { promotionInput, promotionPanel, promotionPrimary, promotionSecondary } from './promotions/PromotionEditorLayout';
import VideoGuideEditor from './VideoGuideEditor';

const iconButton = `${promotionSecondary} min-h-11 min-w-11 px-2`;
function sidebarHref(id) {
  return `${APEX_PANEL_PATH}?view=sidebar-banners&video=${encodeURIComponent(id)}`;
}

function normalizedDraft(video) {
  return { description: '', category: '', thumbnailUrl: '', ...video, ...dashboardVideoPlacements(video) };
}

function VideoPreview({ video }) {
  const [playing, setPlaying] = useState(false);
  const source = video && dashboardVideoSource(video.url.trim());
  return <aside className={`${promotionPanel} space-y-3 p-4`} aria-label="Video preview">
    <h2 className="text-sm font-bold">Video preview</h2>
    {video && <p className="text-sm font-semibold wrap-anywhere">{video.title || 'Untitled video'}</p>}
    {source ? playing ? <>
      <DashboardVideoPlayback video={{ ...video, url: source.url, title: video.title || 'Video preview' }} />
      <button type="button" onClick={() => setPlaying(false)} className={promotionSecondary}>Show thumbnail</button>
    </> : <button type="button" onClick={() => setPlaying(true)} aria-label={`Play ${video.title || 'video preview'}`}
      className="group block w-full cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-theme-primary">
      <VideoCover key={`${source.url}:${video.thumbnailUrl}`} video={{ ...video, url: source.url }} />
    </button> : <div className="grid aspect-video place-items-center rounded-xl bg-slate-100 px-3 text-center text-sm text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
      Select a video or enter a video URL to preview.
    </div>}
    {video?.description && <p className="text-xs leading-relaxed whitespace-pre-wrap text-slate-600 dark:text-zinc-300">{video.description}</p>}
  </aside>;
}

function DashboardLinksEditor({ community, social, onCommunityChange, onSocialChange, busy, available, onSave }) {
  return <form className={`${promotionPanel} space-y-5 p-4 sm:p-6`} onSubmit={(event) => { event.preventDefault(); onSave(); }}>
    <div>
      <h2 className="text-base font-bold">Telegram community</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {DASHBOARD_TRACKS.map((track) => <label key={track} className="block space-y-1 text-sm font-semibold">{DASHBOARD_VIDEO_TRACK_LABELS[track]} link
          <input type="url" placeholder="https://t.me/…" value={community[track] || ''} disabled={!available || busy}
            onChange={(event) => onCommunityChange(track, event.target.value)} className={promotionInput} />
        </label>)}
      </div>
    </div>
    <div className="border-t border-slate-200 pt-4 dark:border-zinc-700">
      <h2 className="text-base font-bold">Social links</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {Object.entries(DASHBOARD_SOCIALS).map(([key, { label }]) => <label key={key} className="block space-y-1 text-sm font-semibold">{label}
          <input type="url" placeholder="https://…" value={social[key] || ''} disabled={!available || busy}
            onChange={(event) => onSocialChange(key, event.target.value)} className={promotionInput} />
        </label>)}
      </div>
    </div>
    <button type="submit" className={promotionPrimary} disabled={!available || busy}>Save dashboard links</button>
  </form>;
}

export default function DashboardContentPanel({ canManageSidebar, requestedVideoId, initialTrack }) {
  const [content, setContent] = useState(null);
  const [community, setCommunity] = useState({});
  const [social, setSocial] = useState({});
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('library');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [track, setTrack] = useState(initialTrack || 'all');
  const [draft, setDraft] = useState(null);
  const [previewId, setPreviewId] = useState(null);
  const [removal, setRemoval] = useState(null);
  const previewRef = useRef(null);
  const openedRequested = useRef(false);

  useEffect(() => {
    const request = new AbortController();
    readDashboardContentEditor(request.signal).then((data) => {
      if (request.signal.aborted) return;
      setContent(data);
      setCommunity(data.community ?? {});
      setSocial(data.social ?? {});
      if (requestedVideoId && !openedRequested.current) {
        openedRequested.current = true;
        const video = data.videos.find(({ id }) => id === requestedVideoId);
        if (video) setDraft(normalizedDraft(video));
        else setError('The requested video could not be found.');
      }
    }, (failure) => {
      if (!request.signal.aborted) setError(failure.message || 'Could not load the video library.');
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [retry, requestedVideoId]);

  const videos = content?.videos ?? [];
  const busy = saving || loading;
  const term = query.trim().toLowerCase();
  const visible = videos.filter((video) => (status === 'all' || video.published === (status === 'published')) &&
    (track === 'all' || video.track === track || video.track === 'both') &&
    (!term || `${video.title} ${video.category ?? ''} ${video.description ?? ''}`.toLowerCase().includes(term)));
  const publishedCount = videos.filter(({ published }) => published).length;
  const chosen = draft ?? videos.find(({ id }) => id === previewId) ?? visible[0];
  const savedDraft = draft?.id ? videos.find(({ id }) => id === draft.id) : null;

  function openEditor(video) {
    setError('');
    setTab('library');
    setDraft(normalizedDraft(video));
  }

  function selectTab(next) {
    setTab(next);
    setDraft(null);
    setError('');
  }

  function showPreview(video) {
    setPreviewId(video.id);
    previewRef.current?.scrollIntoView({ block: 'nearest' });
    previewRef.current?.focus({ preventScroll: true });
  }

  async function save(changes, message, savedVideo = null) {
    if (!content || busy) return;
    setSaving(true);
    setError('');
    try {
      const data = await saveDashboardContentEditor({ ...content, ...changes });
      setContent(data);
      if (savedVideo) {
        setPreviewId(savedVideo.id ?? data.videos[0]?.id);
        setQuery('');
        setStatus('all');
        setTrack('all');
      }
      setDraft(null);
      setRemoval(null);
      notify.success(message);
    } catch (failure) {
      setError(failure.message || 'Could not save the video library.');
    } finally {
      setSaving(false);
    }
  }

  function move(from, to) {
    const next = [...videos];
    const a = next.indexOf(from);
    const b = next.indexOf(to);
    [next[a], next[b]] = [next[b], next[a]];
    save({ videos: next }, 'Video order saved.');
  }

  return <section aria-labelledby="dashboard-content-heading" className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <ApexPanelPageHeading id="dashboard-content-heading" className="text-2xl font-bold sm:text-3xl">Videos</ApexPanelPageHeading>
        <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
          <LoadingNumber loading={loading && !content} value={content ? publishedCount : null} /> published
          {' · '}<LoadingNumber loading={loading && !content} value={content ? videos.length - publishedCount : null} /> drafts
        </p>
      </div>
      <button type="button" disabled={busy || !content || videos.length >= DASHBOARD_VIDEO_LIMIT} onClick={() =>
        openEditor({ title: '', url: '', track: track === 'all' ? initialTrack || 'academic' : track, published: false })} className={promotionPrimary}>
        <Plus aria-hidden="true" className="size-4" />Add video
      </button>
    </div>
    <nav aria-label="Videos workspace" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-zinc-800">
      {[['library', 'Video library'], ['links', 'Community links']].map(([key, label]) => <button key={key} type="button"
        aria-current={key === tab ? 'page' : undefined} className={key === tab ? promotionPrimary : promotionSecondary}
        onClick={() => selectTab(key)} disabled={saving}>{label}</button>)}
    </nav>
    {error && !draft && !removal && <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
      <p className="text-rose-700 dark:text-rose-300">{error}</p>
      <button type="button" disabled={busy} className={promotionSecondary} onClick={() => {
        setError(''); setLoading(true); setRetry((value) => value + 1);
      }}>Reload</button>
    </div>}
    {tab === 'links' ? <DashboardLinksEditor community={community} social={social} busy={busy} available={Boolean(content)}
      onCommunityChange={(key, value) => setCommunity((previous) => ({ ...previous, [key]: value }))}
      onSocialChange={(key, value) => setSocial((previous) => ({ ...previous, [key]: value }))}
      onSave={() => save({ community, social }, 'Dashboard links saved.')} /> :
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,23rem)]">
        {draft ? <VideoGuideEditor key={draft.id ?? 'new'} draft={draft} saving={saving} error={error}
          onChange={(change) => setDraft((previous) => ({ ...previous, ...change }))}
          onBack={() => setDraft(null)} onSave={(video) => save({ videos: video.id
            ? videos.map((item) => item.id === video.id ? video : item) : [video, ...videos] }, 'Video saved.', video)} /> :
          <div className={`${promotionPanel} space-y-3 p-4`} aria-busy={loading}>
            <div className="flex flex-wrap gap-2">
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search videos"
                aria-label="Search video library" className={`${promotionInput} min-w-36 flex-1`} />
              <select aria-label="Filter by publication status" value={status} onChange={(event) => setStatus(event.target.value)} className={`${promotionInput} w-auto!`}>
                <option value="all">All statuses</option><option value="published">Published</option><option value="draft">Drafts</option>
              </select>
              <select aria-label="Filter by exam track" value={track} onChange={(event) => setTrack(event.target.value)} className={`${promotionInput} w-auto!`}>
                <option value="all">All tracks</option>
                {Object.entries(DASHBOARD_VIDEO_TRACK_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
            {loading && !content && <ListRowsSkeleton label="Loading video library" count={3} />}
            {!loading && content && visible.length === 0 && <p className="py-4 text-sm text-slate-500 dark:text-zinc-400">
              {videos.length ? 'No videos match these filters.' : 'Add a YouTube video or upload an MP4 or WebM.'}
            </p>}
            <ol className="divide-y divide-slate-100 dark:divide-zinc-800">
              {visible.map((video, index) => {
                const places = dashboardVideoPlacements(video);
                const labels = Object.entries(DASHBOARD_VIDEO_PLACEMENTS).filter(([key]) => places[key]).map(([, label]) => label);
                const publication = video.published ? 'Unpublish' : 'Publish';
                return <li key={video.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold wrap-anywhere">{video.title}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">{DASHBOARD_VIDEO_TRACK_LABELS[video.track]} · {video.published ? 'Published' : 'Draft'}{video.category ? ` · ${video.category}` : ''}</p>
                    {video.published && <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">{labels.join(' · ') || 'Available for sidebar'}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" aria-label={`Move ${video.title} up`} title="Move up" className={iconButton} disabled={busy || index === 0}
                      onClick={() => move(video, visible[index - 1])}><ArrowUp aria-hidden="true" className="size-4" /></button>
                    <button type="button" aria-label={`Move ${video.title} down`} title="Move down" className={iconButton} disabled={busy || index === visible.length - 1}
                      onClick={() => move(video, visible[index + 1])}><ArrowDown aria-hidden="true" className="size-4" /></button>
                    <button type="button" aria-label={`Preview ${video.title}`} title="Preview" className={iconButton} onClick={() => showPreview(video)}><Eye aria-hidden="true" className="size-4" /></button>
                    <button type="button" aria-label={`Edit ${video.title}`} title="Edit" className={iconButton} disabled={busy} onClick={() => openEditor(video)}><Pencil aria-hidden="true" className="size-4" /></button>
                    <button type="button" aria-label={`${publication} ${video.title}`} disabled={busy} className={promotionSecondary}
                      onClick={() => save({ videos: videos.map((entry) => entry.id === video.id ? { ...entry, published: !entry.published } : entry) },
                        video.published ? 'Video unpublished.' : 'Video published.')}>{publication}</button>
                    {canManageSidebar && video.published && <Link className={iconButton} to={sidebarHref(video.id)} aria-label={`Use ${video.title} in SideBar Banners`} title="Use in SideBar Banners">
                      <Image aria-hidden="true" className="size-4" /><span className="hidden sm:inline">SideBar</span>
                    </Link>}
                    <button type="button" aria-label={`Remove ${video.title}`} className={`${promotionSecondary} text-rose-700 dark:text-rose-300`}
                      onClick={() => { setError(''); setRemoval(video); }} disabled={busy}><Trash2 aria-hidden="true" className="size-4" />Remove</button>
                  </div>
                </li>;
              })}
            </ol>
          </div>}
        <div ref={previewRef} tabIndex={-1} className="min-w-0 xl:sticky xl:top-0 xl:self-start">
          <VideoPreview key={`${chosen?.id}:${chosen?.url}`} video={chosen} />
          {canManageSidebar && savedDraft?.published && !saving && <Link className={`${promotionSecondary} mt-3`} to={sidebarHref(savedDraft.id)}>
            <Play aria-hidden="true" className="size-4" />Open saved video in SideBar Banners
          </Link>}
        </div>
      </div>}
    {removal && <ConfirmDeleteModal native open title="Remove video?" itemLabel={removal.title}
      message="This video will be removed from student guides. Linked sidebar placements will stop showing it."
      confirmLabel="Remove video" busy={saving} error={error} onCancel={() => { setRemoval(null); setError(''); }}
      onConfirm={() => save({ videos: videos.filter(({ id }) => id !== removal.id) }, 'Video removed.')} />}
  </section>;
}
