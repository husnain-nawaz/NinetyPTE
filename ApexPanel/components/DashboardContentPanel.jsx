import { useEffect, useRef, useState } from 'react';
import { Clapperboard, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { DASHBOARD_SOCIALS, DASHBOARD_VIDEO_LIMIT, dashboardImageUrl, dashboardVideoSource } from '../../backend/shared/dashboardContent.js';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { ListRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { notify } from '../../frontend/src/notifications';
import { readDashboardContentEditor, saveDashboardContentEditor } from '../../PTEDashboard/shared/home/dashboardHomeApi';
import PortalDialog from '../../PTEDashboard/shared/PortalDialog';
import { uploadMediaFile } from '../services/apexPanelApi';
import { ApexPanelPageHeading } from './ApexPanelPagePin';

const TRACK_LABELS = { academic: 'PTE Academic', core: 'PTE Core', both: 'Both tracks' };
const FIELD = 'mt-1 block min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900';
const BUTTON = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-theme-primary disabled:cursor-default disabled:opacity-50';
const PRIMARY = `${BUTTON} bg-theme-primary text-theme-on-primary hover:bg-theme-primary-hover`;
const SECONDARY = `${BUTTON} border border-slate-200 hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800`;
const NEW_VIDEO = { title: '', url: '', thumbnailUrl: '', track: 'academic', category: '', featured: false, published: false };

function VideoGuideEditor({ video, saving, error, onClose, onSave }) {
  const [draft, setDraft] = useState(video);
  const [uploading, setUploading] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const uploadInput = useRef(null);
  const busy = uploading || saving;
  const update = (field, value) => setDraft((previous) => ({ ...previous, [field]: value }));

  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    setMediaError('');
    try {
      const { fileUrl } = await uploadMediaFile(file, { purpose: 'video' });
      if (!dashboardVideoSource(fileUrl)) throw new Error('The file was saved without a playable video link.');
      update('url', fileUrl);
    } catch (failure) {
      setMediaError(failure.message || 'The video could not be uploaded.');
    } finally {
      setUploading(false);
    }
  }

  return <PortalDialog title={video.id ? 'Edit video guide' : 'Add video guide'} busy={busy} onClose={onClose}>
    <form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); onSave(draft); }}>
      <label className="block text-sm font-semibold">Title<input autoFocus required maxLength={150} value={draft.title} onChange={(event) => update('title', event.target.value)} className={FIELD} disabled={busy} /></label>
      <div>
        <label className="block text-sm font-semibold">Video link<input value={draft.url} onChange={(event) => update('url', event.target.value)} placeholder="YouTube or HTTPS video link" className={FIELD} disabled={busy} /></label>
        <input ref={uploadInput} type="file" accept="video/mp4,video/webm,.mp4,.webm" hidden onChange={upload} />
        <button type="button" onClick={() => uploadInput.current?.click()} disabled={busy} className={`${SECONDARY} mt-2`}><Upload aria-hidden="true" className="size-4" />{uploading ? 'Uploading…' : 'Upload MP4 or WebM'}</button>
        <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">Uploads must be under 20 MB. Use a video link for larger files.</p>
      </div>
      <label className="block text-sm font-semibold">Thumbnail link <span className="font-normal text-slate-500">(optional)</span>
        <input value={draft.thumbnailUrl || ''} onChange={(event) => update('thumbnailUrl', event.target.value)} placeholder="HTTPS or File Manager link" className={FIELD} disabled={busy} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">Exam track<select value={draft.track} onChange={(event) => update('track', event.target.value)} className={FIELD} disabled={busy}>
          {Object.entries(TRACK_LABELS).map(([track, label]) => <option key={track} value={track}>{label}</option>)}
        </select></label>
        <label className="block text-sm font-semibold">Category<input maxLength={48} value={draft.category} onChange={(event) => update('category', event.target.value)} className={FIELD} disabled={busy} /></label>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.featured} onChange={(event) => update('featured', event.target.checked)} disabled={busy} />Feature on Home</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.published} onChange={(event) => update('published', event.target.checked)} disabled={busy} />Publish to students</label>
      {(mediaError || error) && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{mediaError || error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className={SECONDARY} disabled={busy}>Cancel</button>
        <button type="submit" className={PRIMARY} disabled={busy || !draft.title.trim() || !dashboardVideoSource(draft.url) || Boolean(draft.thumbnailUrl && !dashboardImageUrl(draft.thumbnailUrl))}>{saving ? 'Saving…' : 'Save guide'}</button>
      </div>
    </form>
  </PortalDialog>;
}

export default function DashboardContentPanel() {
  const [content, setContent] = useState(null);
  const [community, setCommunity] = useState({});
  const [social, setSocial] = useState({});
  const [edit, setEdit] = useState(null);
  const [removal, setRemoval] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    readDashboardContentEditor(request.signal).then((data) => {
      if (!request.signal.aborted) {
        setContent(data);
        setCommunity(data.community ?? {});
        setSocial(data.social ?? {});
      }
    }, (failure) => { if (!request.signal.aborted) setError(failure.message || 'Could not load dashboard content.'); });
    return () => request.abort();
  }, [retry]);

  async function save(changes, message) {
    if (saving || !content) return;
    setSaving(true);
    setError('');
    try {
      const data = await saveDashboardContentEditor({ ...content, ...changes });
      setContent(data);
      if (changes.community) {
        setCommunity(data.community);
        setSocial(data.social);
      }
      setEdit(null);
      setRemoval(null);
      notify.success(message);
    } catch (failure) {
      setError(failure.message || 'Could not save dashboard content.');
    } finally {
      setSaving(false);
    }
  }

  return <section aria-labelledby="dashboard-content-heading" className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <ApexPanelPageHeading id="dashboard-content-heading" className="text-2xl font-bold sm:text-3xl">Dashboard Content</ApexPanelPageHeading>
      <button type="button" disabled={saving || !content || content.videos.length >= DASHBOARD_VIDEO_LIMIT} onClick={() => { setError(''); setEdit(NEW_VIDEO); }} className={PRIMARY}><Plus aria-hidden="true" className="size-4" />Add video</button>
    </div>
    {error && !edit && !removal && <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
      <p className="text-rose-700 dark:text-rose-300">{error}</p>
      <button type="button" className={SECONDARY} onClick={() => { setError(''); setRetry((value) => value + 1); }}>Reload</button>
    </div>}
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900">
      <h2 className="flex items-center gap-2 text-base font-bold"><Clapperboard aria-hidden="true" className="size-5" />Video guides</h2>
      {!content && !error && <ListRowsSkeleton label="Loading video guides" count={3} className="mt-3" />}
      {content?.videos.length === 0 && <p className="py-6 text-sm text-slate-500 dark:text-zinc-400">No video guides yet.</p>}
      <ul className="mt-2 divide-y divide-slate-100 dark:divide-zinc-800">
        {content?.videos.map((video) => <li key={video.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold wrap-break-word">{video.title}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">{TRACK_LABELS[video.track]} · {video.published ? 'Published' : 'Draft'}{video.featured ? ' · Featured' : ''}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={SECONDARY} disabled={saving} onClick={() => save({ videos: content.videos.map((item) => item.id === video.id ? { ...item, published: !item.published } : item) }, video.published ? 'Guide unpublished.' : 'Guide published.')}>
              {video.published ? 'Unpublish' : 'Publish'}
            </button>
            <button type="button" className={SECONDARY} disabled={saving} aria-label={`Edit ${video.title}`} onClick={() => { setError(''); setEdit(video); }}><Pencil aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Edit</span></button>
            <button type="button" className={`${SECONDARY} text-rose-700 dark:text-rose-300`} disabled={saving} onClick={() => { setError(''); setRemoval(video); }}><Trash2 aria-hidden="true" className="size-4" />Remove</button>
          </div>
        </li>)}
      </ul>
    </div>
    <form className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900" onSubmit={(event) => { event.preventDefault(); save({ community, social }, 'Dashboard links saved.'); }}>
      <h2 className="text-base font-bold">Telegram community</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {['academic', 'core'].map((track) => <label key={track} className="block text-sm font-semibold">{TRACK_LABELS[track]} link
          <input type="url" placeholder="https://t.me/…" value={community[track] || ''} disabled={!content || saving}
            onChange={(event) => setCommunity((current) => ({ ...current, [track]: event.target.value }))} className={FIELD} />
        </label>)}
      </div>
      <h2 className="border-t border-slate-200 pt-4 text-base font-bold dark:border-zinc-700">Social links</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {Object.entries(DASHBOARD_SOCIALS).map(([key, { label }]) => <label key={key} className="block text-sm font-semibold">{label}
          <input type="url" placeholder="https://…" value={social[key] || ''} disabled={!content || saving}
            onChange={(event) => setSocial((current) => ({ ...current, [key]: event.target.value }))} className={FIELD} />
        </label>)}
      </div>
      <button type="submit" className={PRIMARY} disabled={!content || saving}>Save dashboard links</button>
    </form>
    {edit && <VideoGuideEditor key={edit.id ?? 'new'} video={edit} error={error} saving={saving} onClose={() => { setError(''); setEdit(null); }}
      onSave={(video) => save({ videos: video.id ? content.videos.map((item) => item.id === video.id ? video : item) : [video, ...content.videos] }, 'Video guide saved.')} />}
    {removal && <ConfirmDeleteModal native open title="Remove video guide?" itemLabel={removal.title} message="Remove this guide from the student video library." confirmLabel="Remove guide"
      error={error} busy={saving} onCancel={() => { setError(''); setRemoval(null); }} onConfirm={() => save({ videos: content.videos.filter(({ id }) => id !== removal.id) }, 'Video guide removed.')} />}
  </section>;
}
