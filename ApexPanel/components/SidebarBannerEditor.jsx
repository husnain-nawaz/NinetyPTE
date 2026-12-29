import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SIDEBAR_BANNER_TRACKS, sidebarBannerDestination, sidebarBannerMediaUrl } from '../../backend/shared/sidebarBanners.js';
import { uploadMediaFile } from '../services/apexPanelApi';
import { promotionInput, promotionPanel, promotionPrimary, promotionSecondary } from './promotions/PromotionEditorLayout';

export const sidebarTrackLabels = { both: 'Both tracks', academic: 'PTE Academic', core: 'PTE Core' };

export function newSidebarBanner(type, source) {
  return {
    title: source?.name || source?.title || '',
    type,
    track: source?.track ?? 'both',
    sourceId: source?.id ?? '',
    url: '',
    thumbnailUrl: '',
    destination: '',
    active: false,
  };
}

function BannerMediaField({ label, type, value, onChange, busy, uploading, onUpload }) {
  const mediaLabel = type === 'video' ? 'video' : label.includes('thumbnail') ? 'thumbnail' : 'image';
  return <div className="space-y-2">
    <label className="block space-y-1 text-sm font-semibold">{label}
      <input value={value} onChange={(event) => onChange(event.target.value)} className={promotionInput} maxLength={1024} disabled={busy}
        placeholder={type === 'video' ? 'YouTube or HTTPS MP4/WebM URL' : 'HTTPS or File Manager image URL'} />
    </label>
    <label className={`${promotionSecondary} has-disabled:cursor-default has-disabled:opacity-50 focus-within:outline-2`}>
      <Upload aria-hidden="true" className="size-4" />{uploading ? 'Uploading…' : `Upload ${mediaLabel}`}
      <input type="file" className="sr-only" disabled={busy} accept={type === 'video' ? 'video/mp4,video/webm,.mp4,.webm' : 'image/*'}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) onUpload(file);
        }} />
    </label>
  </div>;
}

export default function SidebarBannerEditor({ draft, source, sourceHref, activationBlock, discountLabel, saving, error, onChange, onSave, onBack }) {
  const [uploading, setUploading] = useState('');
  const [uploadError, setUploadError] = useState('');
  const mounted = useRef(false);
  const busy = saving || Boolean(uploading);
  const video = draft.type === 'video';
  const campaign = draft.type === 'promotion';
  const linked = Boolean(draft.sourceId);
  const trackChoices = video && source && source.track !== 'both' ? [source.track] : SIDEBAR_BANNER_TRACKS;
  const track = trackChoices.includes(draft.track) ? draft.track : trackChoices[0];
  const url = sidebarBannerMediaUrl(draft.type, draft.url);
  const thumbnailUrl = sidebarBannerMediaUrl('image', draft.thumbnailUrl);
  const destination = sidebarBannerDestination(draft.destination);
  const valid = draft.title.trim() && (!draft.url || url) && (!draft.thumbnailUrl || thumbnailUrl) && (!draft.destination || destination) &&
    (video ? linked || url : campaign ? linked : url || destination);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function upload(file, type, key) {
    setUploading(key);
    setUploadError('');
    try {
      const { fileUrl } = await uploadMediaFile(file, { purpose: type });
      if (!mounted.current) return;
      if (!sidebarBannerMediaUrl(type, fileUrl)) throw new Error('The upload did not return a usable link.');
      onChange({ [key]: fileUrl });
    } catch (failure) {
      if (mounted.current) setUploadError(failure.message || 'Could not upload the file.');
    } finally {
      if (mounted.current) setUploading('');
    }
  }

  const imageField = <BannerMediaField label={campaign ? 'Override banner image (optional)' : 'Banner image URL (optional)'} type="image"
    value={draft.url} onChange={(value) => onChange({ url: value })} busy={busy} uploading={uploading === 'url'}
    onUpload={(file) => upload(file, 'image', 'url')} />;
  const destinationField = <label className="block space-y-1 text-sm font-semibold">
    {campaign ? 'Override destination (optional)' : 'Destination link (optional)'}
    <input value={draft.destination} onChange={(event) => onChange({ destination: event.target.value })}
      disabled={busy} maxLength={1024} placeholder="/pricing or https://…" className={promotionInput} />
  </label>;

  return <form className={`${promotionPanel} space-y-5 p-4 sm:p-6`} onSubmit={(event) => {
    event.preventDefault();
    if (valid && !busy) onSave({ ...draft, title: draft.title.trim(), track, url, thumbnailUrl, destination });
  }}>
    <div className="flex items-center gap-3">
      <button type="button" onClick={onBack} disabled={busy} aria-label="Back to banner workspace" className={`${promotionSecondary} size-11 p-0`}>
        <ArrowLeft aria-hidden="true" className="size-4" />
      </button>
      <h2 className="text-lg font-bold">{draft.id ? 'Edit banner' : campaign ? 'Link promotion' : video ? 'Add video' : 'Add custom banner'}</h2>
    </div>
    {linked && <div className="rounded-xl bg-slate-100 p-3 dark:bg-zinc-800">
      <p className="text-sm font-semibold">{source?.name || source?.title || 'Source unavailable'}</p>
      <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">{campaign
        ? 'Uses the campaign’s linked discount, artwork, link, schedule and audience.'
        : 'Uses the published video and thumbnail from the video library.'}</p>
      {video && source && source.track !== 'both' && <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
        This video can appear on {sidebarTrackLabels[source.track]}. Set the source video to Both tracks to show it on both dashboards.
      </p>}
      {discountLabel && <p className="mt-1 text-sm font-semibold">Linked discount · {discountLabel}</p>}
      {sourceHref && <Link to={sourceHref} className="mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-theme-secondary underline dark:text-theme-dark-accent">
        {campaign ? 'Manage promotion discount' : 'Edit source video'}
      </Link>}
    </div>}
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block space-y-1 text-sm font-semibold">Title
        <input required maxLength={150} value={draft.title} onChange={(event) => onChange({ title: event.target.value })} disabled={busy} className={promotionInput} />
      </label>
      <label className="block space-y-1 text-sm font-semibold">Student dashboard
        <select value={track} disabled={busy} onChange={(event) => onChange({ track: event.target.value })} className={promotionInput}>
          {trackChoices.map((key) => <option key={key} value={key}>{sidebarTrackLabels[key]}</option>)}
        </select>
      </label>
    </div>
    {video && !linked && <BannerMediaField label="Video URL" type="video" value={draft.url} onChange={(value) => onChange({ url: value })}
      busy={busy} uploading={uploading === 'url'} onUpload={(file) => upload(file, 'video', 'url')} />}
    {video && <BannerMediaField label="Video thumbnail (optional)" type="image" value={draft.thumbnailUrl}
      onChange={(value) => onChange({ thumbnailUrl: value })} busy={busy} uploading={uploading === 'thumbnailUrl'}
      onUpload={(file) => upload(file, 'image', 'thumbnailUrl')} />}
    {campaign && <details className="space-y-4 rounded-xl border border-slate-200 p-3 dark:border-zinc-700">
      <summary className="cursor-pointer text-sm font-semibold">Custom image or link</summary>
      {imageField}
      {destinationField}
    </details>}
    {!video && !campaign && <>{imageField}{destinationField}<p className="text-xs text-slate-500 dark:text-zinc-400">Add an image, a destination link, or both.</p></>}
    <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
      <input type="checkbox" checked={draft.active} disabled={busy || (!draft.active && Boolean(activationBlock))}
        onChange={(event) => onChange({ active: event.target.checked })} />Show on student dashboards
    </label>
    {activationBlock && <p className="text-xs text-slate-500 dark:text-zinc-400">{activationBlock}</p>}
    {(uploadError || error) && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{uploadError || error}</p>}
    <button type="submit" aria-haspopup="dialog" disabled={busy || !valid} className={promotionPrimary}>{saving ? 'Saving…' : 'Save banner'}</button>
  </form>;
}
