import { useEffect, useId, useRef, useState } from 'react';
import { Eye, EyeOff, GripVertical, Pencil, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import {
  DASHBOARD_VIDEO_LIMIT, DASHBOARD_VIDEO_PLACEMENTS,
  DASHBOARD_VIDEO_TRACK_LABELS, dashboardVideoPlacements, dashboardVideoSource,
} from '../../backend/shared/dashboardContent.js';
import { mergeOrderedSubset } from '../../backend/shared/mergeOrderedSubset.js';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { ListRowsSkeleton, LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import { notify } from '../../frontend/src/notifications';
import { readDashboardContentEditor, saveDashboardContentEditor } from '../../PTEDashboard/shared/home/dashboardHomeApi';
import { DashboardVideoPlayback, VideoCover } from '../../PTEDashboard/shared/videos/DashboardVideos';
import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { TablePagination } from './PaginatedTable';
import { promotionInput, promotionPanel, promotionPrimary, promotionSecondary } from './promotions/PromotionEditorLayout';
import RecycleBinToggle from './recycle-bin/RecycleBinToggle';
import RecycleRecordConfirmation from './recycle-bin/RecycleRecordConfirmation';
import { videosRecycleBin } from './recycle-bin/uiRecycleBinApi';
import useRecycleBin from './recycle-bin/useRecycleBin';
import { useRowReorder } from './useRowReorder';
import VideoGuideEditor from './VideoGuideEditor';

const iconButton = `${promotionSecondary} min-h-11 min-w-11 px-2`;
const deleteButton = `${promotionSecondary} min-h-11 text-rose-700 dark:text-rose-300`;
const VIDEO_PAGE_SIZE = 12;
const libraryStatuses = [['published', 'Published'], ['draft', 'Drafts']];
const deletedDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const videoActions = {
  save: {
    title: 'Save video?', confirmLabel: 'Save video', busyLabel: 'Saving…', confirmIcon: Save, primary: true,
    message: 'Save this video and its guide settings?',
    notice: 'Video saved.',
  },
  publish: {
    title: 'Publish video?', confirmLabel: 'Publish video', busyLabel: 'Publishing…', confirmIcon: Eye, primary: true,
    message: 'This video will appear in its selected student placements and become available for SideBar Banners.',
    notice: 'Video published.',
  },
  unpublish: {
    title: 'Unpublish video?', confirmLabel: 'Unpublish video', busyLabel: 'Unpublishing…', confirmIcon: EyeOff, primary: true,
    message: 'This video will become a draft and disappear from student guides and linked sidebar placements.',
    notice: 'Video unpublished.',
  },
  delete: {
    title: 'Delete video?', confirmLabel: 'Delete video', busyLabel: 'Deleting…',
    message: 'This moves the video to the Recycle Bin. It will disappear from student guides and linked sidebar placements.',
    notice: 'Video moved to the Recycle Bin.',
  },
};
function normalizedDraft(video) {
  return { description: '', category: '', thumbnailUrl: '', ...video, ...dashboardVideoPlacements(video) };
}

function VideoPreview({ video, emptyLabel = 'Select a video or enter a video URL to preview.' }) {
  const [playing, setPlaying] = useState(false);
  const source = dashboardVideoSource(video?.url?.trim());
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
      {emptyLabel}
    </div>}
    {video?.description && <p className="text-xs leading-relaxed whitespace-pre-wrap text-slate-600 dark:text-zinc-300">{video.description}</p>}
  </aside>;
}

export default function DashboardContentPanel({ requestedVideoId, initialTrack }) {
  const [content, setContent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [libraryView, setLibraryView] = useState({ query: '', track: initialTrack || 'all', previewId: null, page: 1 });
  const [deletedView, setDeletedView] = useState({ query: '', track: 'all', previewId: null, page: 1 });
  const [status, setStatus] = useState('published');
  const [draft, setDraft] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const listRef = useRef(null);
  const previewRef = useRef(null);
  const openedRequested = useRef(false);
  const saveInFlight = useRef(false);
  const reorderHelp = useId();
  const bin = useRecycleBin(showDeleted, videosRecycleBin, (_video, action) => {
    if (action === 'restore') reloadLibrary();
    notify.success(action === 'restore' ? 'Video restored as a draft.' : 'Video permanently deleted.');
  });

  useEffect(() => {
    const request = new AbortController();
    readDashboardContentEditor(request.signal).then((data) => {
      if (request.signal.aborted) return;
      setContent(data);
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
  const view = showDeleted ? deletedView : libraryView;
  const { query, track, previewId } = view;
  const setView = showDeleted ? setDeletedView : setLibraryView;
  const term = query.trim().toLowerCase();
  const listed = showDeleted ? bin.items : videos.filter(({ published }) => Boolean(published) === (status === 'published'));
  const filtered = listed.filter((video) => (track === 'all' || video.track === track || video.track === 'both') &&
    (!term || `${video.title} ${video.category ?? ''} ${video.description ?? ''}`.toLowerCase().includes(term)));
  const totalPages = Math.max(1, Math.ceil(filtered.length / VIDEO_PAGE_SIZE));
  const page = Math.min(view.page, totalPages);
  const start = (page - 1) * VIDEO_PAGE_SIZE;
  const visible = filtered.slice(start, start + VIDEO_PAGE_SIZE);
  const publishedCount = videos.filter(({ published }) => published).length;
  const chosen = draft ?? visible.find(({ id }) => id === previewId) ?? visible[0];
  const savedDraft = draft?.id ? videos.find(({ id }) => id === draft.id) : null;
  const canReorder = !showDeleted && filtered.length > 1;
  const rowsDraggable = canReorder && !busy && !draft && !confirmation;
  const reorderRow = useRowReorder(filtered, reorderVideos, {
    listRef, enabled: rowsDraggable, scope: visible.map(({ id }) => id).join(','),
  });

  function changeStatus(nextStatus) {
    if (nextStatus === status) return;
    setStatus(nextStatus);
    setLibraryView((previous) => ({ ...previous, page: 1 }));
  }

  function changePage(nextPage) {
    setView((previous) => ({ ...previous, page: nextPage, previewId: null }));
    listRef.current?.focus({ preventScroll: true });
    listRef.current?.scrollIntoView({ block: 'start' });
  }

  function openEditor(video) {
    setError('');
    setDraft(normalizedDraft(video));
  }

  function showPreview(video) {
    setView((view) => ({ ...view, previewId: video.id }));
    previewRef.current?.scrollIntoView({ block: 'nearest' });
    previewRef.current?.focus({ preventScroll: true });
  }

  function reloadLibrary() {
    setError('');
    setLoading(true);
    setRetry((value) => value + 1);
  }

  async function save(changes, message, { video, optimistic = false } = {}) {
    if (!content || loading || saveInFlight.current) return;
    const next = { ...content, ...changes };
    saveInFlight.current = true;
    setSaving(true);
    setError('');
    if (optimistic) setContent(next);
    try {
      const data = await saveDashboardContentEditor(next);
      setContent(data);
      if (video) {
        const savedId = video.id ?? data.videos[0]?.id;
        const savedIndex = data.videos.filter(({ published }) => Boolean(published) === video.published)
          .findIndex(({ id }) => id === savedId);
        setLibraryView({ query: '', track: 'all', previewId: savedId, page: Math.floor(Math.max(0, savedIndex) / VIDEO_PAGE_SIZE) + 1 });
        setStatus(video.published ? 'published' : 'draft');
      }
      setDraft(null);
      setConfirmation(null);
      notify.success(message);
    } catch (failure) {
      if (optimistic) setContent(content);
      setError(failure.message || 'Could not save the video library.');
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }

  function requestAction(kind, video, fromEditor = false) {
    setError('');
    setConfirmation({ kind, video, fromEditor });
  }

  function saveEditedVideo(video, notice) {
    const next = video.id ? videos.map((item) => item.id === video.id ? video : item) : [video, ...videos];
    save({ videos: next }, notice, { video });
  }

  function submitVideo(video) {
    if (video.published !== Boolean(savedDraft?.published)) {
      requestAction(video.published ? 'publish' : 'unpublish', video, true);
    } else {
      requestAction('save', video, true);
    }
  }

  function confirmAction() {
    const { kind, video, fromEditor } = confirmation;
    const { notice } = videoActions[kind];
    if (fromEditor) {
      saveEditedVideo(video, notice);
      return;
    }
    const next = kind === 'delete' ? videos.filter(({ id }) => id !== video.id)
      : videos.map((item) => item.id === video.id ? { ...item, published: kind === 'publish' } : item);
    save({ videos: next }, notice);
  }

  function reorderVideos(ordered) {
    const videoById = new Map(videos.map((video) => [video.id, video]));
    const nextOrder = mergeOrderedSubset([...videoById.keys()], ordered.map(({ id }) => id));
    if (nextOrder) save({ videos: nextOrder.map((id) => videoById.get(id)) }, 'Video Guide order saved.', { optimistic: true });
  }

  const listLoading = showDeleted ? bin.loading : loading && !content;
  const emptyMessage = listed.length ? 'No videos match these filters.'
    : showDeleted ? 'No deleted videos.' : status === 'published' ? 'No published videos yet.' : 'No draft videos.';

  return <section aria-labelledby="dashboard-content-heading" className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <ApexPanelPageHeading id="dashboard-content-heading" className="text-2xl font-bold sm:text-3xl">Videos</ApexPanelPageHeading>
        <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
          <LoadingNumber loading={loading && !content} value={content ? publishedCount : null} /> published
          {' · '}<LoadingNumber loading={loading && !content} value={content ? videos.length - publishedCount : null} /> drafts
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <RecycleBinToggle active={showDeleted} backLabel="Back to videos" className={promotionSecondary} disabled={busy || Boolean(draft)}
          onClick={() => { if (!showDeleted) bin.reload(); setShowDeleted(!showDeleted); }} />
        {!showDeleted && <button type="button" disabled={busy || !content || videos.length >= DASHBOARD_VIDEO_LIMIT} onClick={() =>
          openEditor({ title: '', url: '', track: track === 'all' ? initialTrack || 'academic' : track, published: false })} className={promotionPrimary}>
          <Plus aria-hidden="true" className="size-4" />Add video
        </button>}
      </div>
    </div>
    {error && !draft && !confirmation && !showDeleted && <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
      <p className="text-rose-700 dark:text-rose-300">{error}</p>
      <button type="button" disabled={busy} className={promotionSecondary} onClick={reloadLibrary}>Reload</button>
    </div>}
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,23rem)]">
      {draft ? <VideoGuideEditor key={draft.id ?? 'new'} draft={draft} saving={saving} error={confirmation ? '' : error}
        onChange={(change) => setDraft((previous) => ({ ...previous, ...change }))}
        onBack={() => setDraft(null)} onSave={submitVideo} /> :
        <div className={`${promotionPanel} space-y-3 p-4`} aria-busy={showDeleted ? bin.loading : busy}>
          {showDeleted ? <h2 className="flex min-h-11 items-center text-base font-bold">Recycle Bin</h2> :
            <div role="group" aria-label="Video status" className="flex flex-wrap gap-2">
              {libraryStatuses.map(([value, label]) => <button key={value} type="button" aria-pressed={status === value}
                className={`${status === value ? promotionPrimary : promotionSecondary} min-h-11`} onClick={() => changeStatus(value)}>{label}</button>)}
            </div>}
          <div className="flex flex-wrap gap-2">
            <input type="search" value={query} onChange={(event) => setView({ ...view, query: event.target.value, page: 1 })} placeholder="Search videos"
              aria-label={showDeleted ? 'Search deleted videos' : 'Search video library'} className={`${promotionInput} min-w-36 flex-1`} />
            <select aria-label="Filter by exam track" value={track} onChange={(event) => setView({ ...view, track: event.target.value, page: 1 })}
              className={`${promotionInput} w-auto!`}>
              <option value="all">All tracks</option>
              {Object.entries(DASHBOARD_VIDEO_TRACK_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
          {listLoading && <ListRowsSkeleton label={showDeleted ? 'Loading deleted videos' : 'Loading video library'} count={3} />}
          {showDeleted && bin.error && <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
            <p className="text-rose-700 dark:text-rose-300">{bin.error}</p>
            <button type="button" className={promotionSecondary} onClick={bin.reload}>Retry</button>
          </div>}
          {(showDeleted ? !bin.loading && !bin.error : !loading && content) && visible.length === 0 &&
            <p className="py-4 text-sm text-slate-500 dark:text-zinc-400">{emptyMessage}</p>}
          {canReorder && <p id={reorderHelp} className="text-xs text-slate-600 dark:text-zinc-400">
            <span className="hidden pointer-fine:inline">Drag a video row to change its order in the Video Guide.</span>
            <span className="pointer-fine:hidden">Press and hold a video row, then drag to change its order.</span>
            <span className="sr-only"> With the keyboard, use Alt+Up or Alt+Down on a row.</span>
          </p>}
          <ol ref={listRef} tabIndex={-1} aria-label={showDeleted ? 'Deleted videos' : 'Video order'}
            className="@container divide-y divide-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary dark:divide-zinc-800">
            {visible.map((video, index) => {
              const places = dashboardVideoPlacements(video);
              const labels = Object.entries(DASHBOARD_VIDEO_PLACEMENTS).filter(([key]) => places[key]).map(([, label]) => label);
              const publication = video.published ? 'Unpublish' : 'Publish';
              const videoStatus = showDeleted ? 'Deleted' : video.published ? 'Published' : 'Draft';
              return <li key={video.id} tabIndex={canReorder ? -1 : undefined} {...reorderRow(start + index)} aria-describedby={rowsDraggable ? reorderHelp : undefined}
                className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-x-2 gap-y-2 px-1 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary data-[row-draggable=true]:cursor-grab data-[row-draggable=true]:select-none data-[row-dragging=true]:cursor-grabbing data-[row-dragging=true]:opacity-60 data-[drop-target=true]:bg-theme-primary/10 data-[drop-target=true]:ring-1 data-[drop-target=true]:ring-inset data-[drop-target=true]:ring-theme-primary @min-[40rem]:grid-cols-[1.25rem_minmax(0,1fr)_auto]">
                <span aria-hidden="true" className="self-start pt-0.5 text-slate-400 dark:text-zinc-400 @min-[40rem]:self-center">
                  {canReorder && <GripVertical className="size-4" />}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold wrap-anywhere">{video.title}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">{DASHBOARD_VIDEO_TRACK_LABELS[video.track]} · {videoStatus}{video.category ? ` · ${video.category}` : ''}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
                    {showDeleted ? <time dateTime={video.deletedAt}>{deletedDate.format(new Date(video.deletedAt))}</time> : labels.join(' · ') || 'Sidebar only'}
                  </p>
                </div>
                <div className="col-start-2 flex flex-wrap items-center gap-1.5 @min-[40rem]:col-start-3 @min-[40rem]:justify-end">
                  <button type="button" aria-label={`Preview ${video.title}`} title="Preview" className={iconButton} onClick={() => showPreview(video)}><Eye aria-hidden="true" className="size-4" /></button>
                  {showDeleted ? <>
                    <button type="button" aria-haspopup="dialog" aria-label={`Restore ${video.title}`} title="Restore" className={iconButton}
                      onClick={() => bin.requestRestore(video)}><RotateCcw aria-hidden="true" className="size-4" /></button>
                    <button type="button" aria-haspopup="dialog" aria-label={`Delete ${video.title} permanently`} data-apex-action="delete" className={deleteButton}
                      onClick={() => bin.requestPurge(video)}><Trash2 aria-hidden="true" className="size-4" />Delete permanently</button>
                  </> : <>
                    <button type="button" aria-label={`Edit ${video.title}`} title="Edit" className={iconButton} disabled={busy} onClick={() => openEditor(video)}><Pencil aria-hidden="true" className="size-4" /></button>
                    <button type="button" aria-haspopup="dialog" aria-label={`${publication} ${video.title}`} disabled={busy} className={`${promotionSecondary} min-h-11 w-26`}
                      onClick={() => requestAction(video.published ? 'unpublish' : 'publish', video)}>{publication}</button>
                    <button type="button" aria-haspopup="dialog" aria-label={`Delete ${video.title}`} data-apex-action="delete" className={deleteButton}
                      onClick={() => requestAction('delete', video)} disabled={busy}><Trash2 aria-hidden="true" className="size-4" />Delete</button>
                  </>}
                </div>
              </li>;
            })}
          </ol>
          {totalPages > 1 && <TablePagination label={showDeleted ? 'Deleted video pages' : 'Video library pages'} itemName="video"
            page={page} pageSize={VIDEO_PAGE_SIZE} data={{ items: visible, page, pageSize: VIDEO_PAGE_SIZE, total: filtered.length, totalPages }}
            onPageChange={changePage} />}
        </div>}
      <div ref={previewRef} tabIndex={-1} className="min-w-0 xl:sticky xl:top-0 xl:self-start">
        <VideoPreview key={`${showDeleted}:${chosen?.id}:${chosen?.url}`} video={chosen} emptyLabel={showDeleted ? 'Select a video to preview.' : undefined} />
      </div>
    </div>
    {showDeleted && bin.target && <RecycleRecordConfirmation action={bin.target.action} label={bin.target.item.title}
      message={bin.target.action === 'restore' ? 'The video will return to the library as a draft.' : 'This deletes the video guide from the library and its Recycle Bin.'}
      onClose={bin.closeConfirmation} onConfirm={bin.confirmAction} />}
    {confirmation && <ConfirmDeleteModal native open {...videoActions[confirmation.kind]} itemLabel={confirmation.video.title}
      busy={saving} error={error} onCancel={() => setConfirmation(null)} onConfirm={confirmAction} />}
  </section>;
}
