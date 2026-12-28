import { useEffect, useState } from 'react';
import { Eye, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { ACTIVE_SIDEBAR_BANNER_LIMIT, SIDEBAR_BANNER_LIBRARY_LIMIT, sidebarBannerDestination, sidebarBannerMediaUrl } from '../../backend/shared/sidebarBanners.js';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { ListRowsSkeleton, LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import { notify } from '../../frontend/src/notifications';
import { SidebarBannerCover } from '../../PTEDashboard/shared/home/DashboardSidebarBanners';
import PortalDialog from '../../PTEDashboard/shared/PortalDialog';
import { DashboardVideoPlayer } from '../../PTEDashboard/shared/videos/DashboardVideos';
import { apiRequest } from '../services/adminApiRequest';
import { uploadMediaFile } from '../services/apexPanelApi';
import { ApexPanelPageHeading } from './ApexPanelPagePin';

const editorEndpoint = '/api/ui-control/sidebar-banners/editor';
const newBanner = { title: '', type: 'image', url: '', thumbnailUrl: '', destination: '', active: false };
const field = 'mt-1 block min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900';
const button = 'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-theme-primary disabled:cursor-default disabled:opacity-50';
const primary = `${button} bg-theme-primary text-theme-on-primary hover:bg-theme-primary-hover`;
const secondary = `${button} border border-slate-200 hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800`;

function BannerMediaField({ label, type, value, onChange, busy, uploading, optional = false, onUpload }) {
  return <div>
    <label className="block text-sm font-semibold">{label}
      <input value={value} onChange={(event) => onChange(event.target.value)} className={field} maxLength={1024} disabled={busy} required={!optional}
        placeholder={type === 'video' ? 'YouTube or HTTPS MP4/WebM link' : 'HTTPS or File Manager image link'} />
    </label>
    <label className={`${secondary} mt-2 has-disabled:cursor-default has-disabled:opacity-50 focus-within:outline-2 focus-within:outline-theme-primary`}>
      <Upload aria-hidden="true" className="size-4" />{uploading ? 'Uploading…' : `Upload ${type === 'video' ? 'video' : optional ? 'thumbnail' : 'image'}`}
      <input type="file" className="sr-only" disabled={busy} accept={type === 'video' ? 'video/mp4,video/webm,.mp4,.webm' : 'image/*'}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) onUpload(file);
        }} />
    </label>
  </div>;
}

function SidebarBannerEditor({ banner, canActivate, saving, error, onClose, onSave, onPreview }) {
  const [draft, setDraft] = useState(banner);
  const [uploading, setUploading] = useState('');
  const [uploadError, setUploadError] = useState('');
  const busy = saving || Boolean(uploading);
  const update = (change) => setDraft((previous) => ({ ...previous, ...change }));
  const isVideo = draft.type === 'video';
  const url = sidebarBannerMediaUrl(draft.type, draft.url);
  const thumbnailUrl = sidebarBannerMediaUrl('image', draft.thumbnailUrl);
  const destination = sidebarBannerDestination(draft.destination);
  const valid = Boolean(draft.title.trim() && url && (isVideo ? !draft.thumbnailUrl || thumbnailUrl : !draft.destination || destination));
  const normalized = { ...draft, title: draft.title.trim(), url, thumbnailUrl, destination };

  async function upload(file, type, key) {
    setUploading(key);
    setUploadError('');
    try {
      const { fileUrl } = await uploadMediaFile(file, { purpose: type });
      if (!sidebarBannerMediaUrl(type, fileUrl)) throw new Error('The upload did not return a usable media link.');
      update({ [key]: fileUrl });
    } catch (failure) {
      setUploadError(failure.message || 'Could not upload the file.');
    } finally {
      setUploading('');
    }
  }

  return <PortalDialog title={banner.id ? 'Edit banner' : 'Add banner'} busy={busy} onClose={onClose}>
    <form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); if (valid && !busy) onSave(normalized); }}>
      <label className="block text-sm font-semibold">Title
        <input autoFocus required maxLength={150} value={draft.title} onChange={(event) => update({ title: event.target.value })} disabled={busy} className={field} />
      </label>
      <label className="block text-sm font-semibold">Banner type
        <select value={draft.type} disabled={busy} className={field} onChange={(event) => {
          setUploadError('');
          update({ type: event.target.value, url: '', thumbnailUrl: '', destination: '' });
        }}>
          <option value="image">Image</option>
          <option value="video">Video</option>
        </select>
      </label>
      <BannerMediaField label={isVideo ? 'Video link' : 'Image link'} type={draft.type} value={draft.url}
        onChange={(value) => update({ url: value })} busy={busy} uploading={uploading === 'url'}
        onUpload={(file) => upload(file, draft.type, 'url')} />
      {isVideo ? <BannerMediaField label="Video thumbnail (optional)" type="image" value={draft.thumbnailUrl}
        onChange={(value) => update({ thumbnailUrl: value })} busy={busy} uploading={uploading === 'thumbnailUrl'} optional
        onUpload={(file) => upload(file, 'image', 'thumbnailUrl')} /> :
        <label className="block text-sm font-semibold">Destination link (optional)
          <input value={draft.destination} onChange={(event) => update({ destination: event.target.value })}
            disabled={busy} maxLength={1024} placeholder="/pricing or HTTPS link" className={field} />
        </label>}
      <p className="text-xs text-slate-500 dark:text-zinc-400">For banner images and thumbnails, use a wide image such as 1375 × 500 px. Uploads must be under 20 MB.</p>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={draft.active} disabled={busy || !canActivate}
          onChange={(event) => update({ active: event.target.checked })} />Show on student dashboards
      </label>
      {!canActivate && <p className="text-xs text-slate-500 dark:text-zinc-400">Deactivate a banner to free up a slot.</p>}
      {(uploadError || error) && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{uploadError || error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} disabled={busy} className={secondary}>Cancel</button>
        <button type="button" onClick={() => onPreview(normalized)} disabled={busy || !valid} className={secondary}><Eye aria-hidden="true" className="size-4" />Preview</button>
        <button type="submit" disabled={busy || !valid} className={primary}>{saving ? 'Saving…' : 'Save banner'}</button>
      </div>
    </form>
  </PortalDialog>;
}

function SidebarBannerPreview({ banner, onClose }) {
  const [playing, setPlaying] = useState(false);
  return <>
    <PortalDialog title={`Preview ${banner.title}`} onClose={onClose} wide>
      <div className="p-5"><SidebarBannerCover banner={banner} onPlay={() => setPlaying(true)} /></div>
    </PortalDialog>
    {playing && <DashboardVideoPlayer video={banner} onClose={() => setPlaying(false)} />}
  </>;
}

export default function SidebarBannersPanel() {
  const [content, setContent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState(null);
  const [preview, setPreview] = useState(null);
  const [removal, setRemoval] = useState(null);

  useEffect(() => {
    const request = new AbortController();
    apiRequest(editorEndpoint, { signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setContent(data);
    }, (failure) => {
      if (!request.signal.aborted) setError(failure.message || 'Could not load sidebar banners.');
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [retry]);

  const banners = content?.banners ?? [];
  const activeCount = banners.filter(({ active }) => active).length;
  const full = activeCount >= ACTIVE_SIDEBAR_BANNER_LIMIT;
  const busy = saving || loading;

  async function save(bannersToSave, message) {
    if (!content || busy) return;
    setSaving(true);
    setError('');
    try {
      const data = await apiRequest(editorEndpoint, {
        method: 'PUT', body: JSON.stringify({ banners: bannersToSave, revision: content.revision }),
      });
      setContent(data);
      setEdit(null);
      setRemoval(null);
      notify.success(message);
    } catch (failure) {
      setError(failure.message || 'Could not save sidebar banners.');
    } finally {
      setSaving(false);
    }
  }

  function openEditor(banner) {
    setError('');
    setEdit(banner);
  }

  return <section aria-labelledby="sidebar-banners-heading" className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <ApexPanelPageHeading id="sidebar-banners-heading" className="text-2xl font-bold sm:text-3xl">SideBar Banners</ApexPanelPageHeading>
        <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
          <span className="inline-block min-w-6 tabular-nums"><LoadingNumber loading={loading && !content} value={content ? activeCount : null} /></span>
          {' / '}{ACTIVE_SIDEBAR_BANNER_LIMIT} active on student dashboards
        </p>
      </div>
      <button type="button" disabled={busy || !content || banners.length >= SIDEBAR_BANNER_LIBRARY_LIMIT}
        onClick={() => openEditor(newBanner)} className={primary}><Plus aria-hidden="true" className="size-4" />Add banner</button>
    </div>
    {error && !edit && !removal && <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
      <p className="text-rose-700 dark:text-rose-300">{error}</p>
      <button type="button" disabled={busy} className={secondary} onClick={() => {
        setError(''); setLoading(true); setRetry((value) => value + 1);
      }}>Reload</button>
    </div>}
    {full && <p className="text-sm text-slate-500 dark:text-zinc-400">Deactivate a banner before activating another.</p>}
    <div className="rounded-xl border border-slate-200 bg-white px-4 dark:border-zinc-700 dark:bg-zinc-900" aria-busy={loading}>
      {loading && !content && <ListRowsSkeleton label="Loading sidebar banners" count={3} className="py-3" />}
      {!busy && content && !banners.length && <p className="py-6 text-sm text-slate-500 dark:text-zinc-400">No sidebar banners yet.</p>}
      <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
        {banners.map((banner) => <li key={banner.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold wrap-break-word">{banner.title}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">{banner.type === 'image' ? 'Image' : 'Video'} · {banner.active ? 'Active' : 'Inactive'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-label={`Preview ${banner.title}`} className={secondary} onClick={() => setPreview(banner)}>
              <Eye aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Preview</span>
            </button>
            <button type="button" aria-label={`Edit ${banner.title}`} disabled={busy} className={secondary} onClick={() => openEditor(banner)}>
              <Pencil aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Edit</span>
            </button>
            <button type="button" className={secondary} disabled={busy || (!banner.active && full)}
              aria-label={`${banner.active ? 'Deactivate' : 'Activate'} ${banner.title}`}
              onClick={() => save(banners.map((item) => item.id === banner.id ? { ...item, active: !item.active } : item),
                banner.active ? 'Banner deactivated.' : 'Banner activated.')}>{banner.active ? 'Deactivate' : 'Activate'}</button>
            <button type="button" onClick={() => { setError(''); setRemoval(banner); }} disabled={busy}
              className={`${secondary} text-rose-700 dark:text-rose-300`} aria-label={`Remove ${banner.title}`}>
              <Trash2 aria-hidden="true" className="size-4" />Remove
            </button>
          </div>
        </li>)}
      </ul>
    </div>
    {edit && <SidebarBannerEditor banner={edit} saving={saving} error={error} canActivate={edit.active || !full}
      onClose={() => setEdit(null)} onPreview={setPreview}
      onSave={(banner) => save(banner.id ? banners.map((item) => item.id === banner.id ? banner : item) : [banner, ...banners], 'Banner saved.')} />}
    {preview && <SidebarBannerPreview banner={preview} onClose={() => setPreview(null)} />}
    {removal && <ConfirmDeleteModal native open title="Remove sidebar banner" itemLabel={removal.title}
      message="Remove this banner from the sidebar banner list?" confirmLabel="Remove banner" busyLabel="Removing…" busy={saving} error={error}
      onCancel={() => setRemoval(null)}
      onConfirm={() => save(banners.filter((item) => item.id !== removal.id), 'Banner removed.')} />}
  </section>;
}
