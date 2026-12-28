import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Upload } from 'lucide-react';
import { DASHBOARD_VIDEO_PLACEMENTS, DASHBOARD_VIDEO_TRACK_LABELS, dashboardImageUrl, dashboardVideoSource } from '../../backend/shared/dashboardContent.js';
import { uploadMediaFile } from '../services/apexPanelApi';
import { promotionInput, promotionPanel, promotionPrimary, promotionSecondary } from './promotions/PromotionEditorLayout';

function UploadGuideMedia({ type, busy, uploading, onUpload }) {
  const video = type === 'video';
  return <label className={`${promotionSecondary} mt-2 has-disabled:cursor-default has-disabled:opacity-50 focus-within:outline-2`}>
    <Upload aria-hidden="true" className="size-4" />{uploading ? 'Uploading…' : video ? 'Upload MP4 or WebM' : 'Upload thumbnail'}
    <input type="file" className="sr-only" disabled={busy} accept={video ? 'video/mp4,video/webm,.mp4,.webm' : 'image/*'} onChange={(event) => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (file) onUpload(file);
    }} />
  </label>;
}

export default function VideoGuideEditor({ draft, saving, error, onChange, onBack, onSave }) {
  const [uploading, setUploading] = useState('');
  const [mediaError, setMediaError] = useState('');
  const mounted = useRef(false);
  const busy = saving || Boolean(uploading);
  const source = dashboardVideoSource(draft.url.trim());
  const thumbnail = dashboardImageUrl(draft.thumbnailUrl.trim());
  const valid = Boolean(draft.title.trim() && source && (!draft.thumbnailUrl.trim() || thumbnail));

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function upload(file, type) {
    setUploading(type);
    setMediaError('');
    try {
      const { fileUrl } = await uploadMediaFile(file, { purpose: type });
      if (!mounted.current) return;
      const url = type === 'video' ? dashboardVideoSource(fileUrl)?.url : dashboardImageUrl(fileUrl);
      if (!url) throw new Error('The upload did not return a usable link.');
      onChange({ [type === 'video' ? 'url' : 'thumbnailUrl']: url });
    } catch (failure) {
      if (mounted.current) setMediaError(failure.message || 'Could not upload the file.');
    } finally {
      if (mounted.current) setUploading('');
    }
  }

  return <form className={`${promotionPanel} space-y-5 p-4 sm:p-6`} onSubmit={(event) => {
    event.preventDefault();
    if (valid && !busy) onSave({ ...draft, title: draft.title.trim(), url: source.url, thumbnailUrl: thumbnail });
  }}>
    <div className="flex items-center gap-3">
      <button type="button" onClick={onBack} disabled={busy} aria-label="Back to video library" className={`${promotionSecondary} size-11 p-0`}>
        <ArrowLeft aria-hidden="true" className="size-4" />
      </button>
      <h2 className="text-lg font-bold">{draft.id ? 'Edit video' : 'Add video'}</h2>
    </div>
    <label className="block space-y-1 text-sm font-semibold">Title
      <input required maxLength={150} value={draft.title} onChange={(event) => onChange({ title: event.target.value })} disabled={busy} className={promotionInput} />
    </label>
    <div>
      <label className="block space-y-1 text-sm font-semibold">Video URL
        <input value={draft.url} maxLength={1024} onChange={(event) => onChange({ url: event.target.value })} disabled={busy}
          placeholder="YouTube or HTTPS MP4/WebM URL" className={promotionInput} />
      </label>
      {draft.url.trim() && !source && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">Enter a YouTube or HTTPS MP4/WebM URL.</p>}
      <UploadGuideMedia type="video" busy={busy} uploading={uploading === 'video'} onUpload={(file) => upload(file, 'video')} />
    </div>
    <div>
      <label className="block space-y-1 text-sm font-semibold">Thumbnail URL (optional)
        <input value={draft.thumbnailUrl} maxLength={1024} onChange={(event) => onChange({ thumbnailUrl: event.target.value })} disabled={busy}
          placeholder="HTTPS or File Manager image URL" className={promotionInput} />
      </label>
      {draft.thumbnailUrl.trim() && !thumbnail && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">Enter an HTTPS or File Manager image URL.</p>}
      <UploadGuideMedia type="image" busy={busy} uploading={uploading === 'image'} onUpload={(file) => upload(file, 'image')} />
      <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">YouTube supplies a thumbnail automatically. Uploads must be under 20 MB.</p>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block space-y-1 text-sm font-semibold">Exam track
        <select value={draft.track} onChange={(event) => onChange({ track: event.target.value })} disabled={busy} className={promotionInput}>
          {Object.entries(DASHBOARD_VIDEO_TRACK_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="block space-y-1 text-sm font-semibold">Category
        <input maxLength={48} value={draft.category} onChange={(event) => onChange({ category: event.target.value })} disabled={busy} className={promotionInput} />
      </label>
    </div>
    <label className="block space-y-1 text-sm font-semibold">Description (optional)
      <textarea rows={3} maxLength={600} value={draft.description} onChange={(event) => onChange({ description: event.target.value })} disabled={busy} className={promotionInput} />
    </label>
    <fieldset disabled={busy} className="space-y-1 rounded-xl border border-slate-200 px-3 pb-2 dark:border-zinc-700">
      <legend className="px-1 text-sm font-semibold">Student visibility</legend>
      <label className="flex min-h-10 items-center gap-2 text-sm font-bold">
        <input type="checkbox" checked={draft.published} onChange={(event) => onChange({ published: event.target.checked })} />Publish to students
      </label>
      {Object.entries(DASHBOARD_VIDEO_PLACEMENTS).map(([key, label]) => <label key={key} className="flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" checked={draft[key]} onChange={(event) => onChange({ [key]: event.target.checked })} />{label}
      </label>)}
      <p className="pb-1 text-xs text-slate-500 dark:text-zinc-400">Published videos are also available to select in SideBar Banners.</p>
    </fieldset>
    {(mediaError || error) && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{mediaError || error}</p>}
    <button type="submit" aria-haspopup="dialog" disabled={busy || !valid} className={promotionPrimary}>{saving ? 'Saving…' : 'Save video'}</button>
  </form>;
}
