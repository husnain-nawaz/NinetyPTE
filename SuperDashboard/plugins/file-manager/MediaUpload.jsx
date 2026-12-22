import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { notify } from '../../../frontend/src/notifications';
import {
  MEDIA_PURPOSE_LABELS, MEDIA_TRACK_LABELS, QUESTION_UPLOAD_MODULES,
} from '../../../backend/modules/media/mediaUploadTargets.js';
import { uploadMediaFile } from '../../services/superAdminApi';
import FileManagerDialog from './FileManagerDialog';
import { MEDIA_TYPES } from './fileManagerMedia';

const fieldClass = 'mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800';

export default function MediaUpload({ destination, initialFiles, onComplete, onClose }) {
  const [files, setFiles] = useState(initialFiles);
  const [moduleKey, setModuleKey] = useState(destination?.moduleKey || '');
  const [selectedTrack, setSelectedTrack] = useState(destination?.track || '');
  const [chosenPurpose, setChosenPurpose] = useState(destination?.purpose || '');
  const [progress, setProgress] = useState(null);
  const [summary, setSummary] = useState(null);
  const uploading = useRef(false);
  const target = QUESTION_UPLOAD_MODULES.find(({ key }) => key === moduleKey);
  const track = selectedTrack || (target?.tracks.length === 1 ? target.tracks[0] : '');
  const scope = target && track ? `${target.key}/${track}` : undefined;
  const purpose = chosenPurpose || (target?.purposes.length === 1 ? target.purposes[0] : '');
  const accept = purpose ? MEDIA_TYPES[purpose].accept : target?.purposes.map((type) => MEDIA_TYPES[type].accept).join(',');

  function stageFiles(next) {
    setFiles(next);
    setSummary(null);
  }

  async function uploadFiles() {
    if (uploading.current || !files.length || (target && !track)) return;
    uploading.current = true;
    setSummary(null);
    let added = 0;
    let reused = 0;
    const failures = [];
    try {
      for (const [index, file] of files.entries()) {
        setProgress({ current: index + 1, total: files.length });
        try {
          const result = await uploadMediaFile(file, { purpose: purpose || undefined, scope });
          if (result.reused) reused += 1;
          else added += 1;
        } catch (error) {
          failures.push({ file, message: error.message || 'Upload failed.' });
        }
      }
      setFiles(failures.map(({ file }) => file));
      setSummary({ added, reused, failures });
      if (added) notify.created(`Uploaded ${added} ${added === 1 ? 'file' : 'files'} to File Manager.`, { recordAdmin: true, section: 'File Manager' });
      if (added || reused) onComplete();
    } finally {
      uploading.current = false;
      setProgress(null);
    }
  }

  return (
    <FileManagerDialog title="Upload files" onClose={onClose} busy={Boolean(progress)} onDropFiles={stageFiles} dropLabel="Drop files to select them">
      <fieldset disabled={Boolean(progress)} className="space-y-3">
        <label className="block text-xs font-bold">
          Upload destination
          <select className={fieldClass} value={target?.key || ''} onChange={(event) => {
            setModuleKey(event.target.value);
            setSelectedTrack('');
            setChosenPurpose('');
          }}>
            <option value="">General</option>
            {QUESTION_UPLOAD_MODULES.map(({ key, title, skillLabel }) => (
              <option key={key} value={key}>{skillLabel} / {title}</option>
            ))}
          </select>
        </label>
        {target && (
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-bold">
              Track
              <select className={fieldClass} value={track} onChange={(event) => setSelectedTrack(event.target.value)}>
                {target.tracks.length > 1 && <option value="" disabled>Choose track</option>}
                {target.tracks.map((track) => <option key={track} value={track}>{MEDIA_TRACK_LABELS[track]}</option>)}
              </select>
            </label>
            <label className="text-xs font-bold">
              Media type
              <select className={fieldClass} value={purpose} onChange={(event) => setChosenPurpose(event.target.value)}>
                {target.purposes.length > 1 && <option value="">Match each file</option>}
                {target.purposes.map((type) => <option key={type} value={type}>{MEDIA_TYPES[type].label}</option>)}
              </select>
            </label>
          </div>
        )}
        <p className="text-xs text-slate-600 dark:text-zinc-300">
          {target ? `Allowed here: ${target.purposes.map((type) => MEDIA_PURPOSE_LABELS[type]).join(', ')}. Up to 8 MB for images and audio, and 24 MB for video.` : 'Website resources and other files smaller than 20 MB each.'}
        </p>
        <label className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-dashed border-cyan-400/60 bg-cyan-50/60 px-4 py-3 text-sm focus-within:ring-2 focus-within:ring-cyan-500 dark:bg-cyan-950/20">
          <span className="inline-flex items-center gap-2 font-bold text-cyan-800 dark:text-cyan-200"><Upload aria-hidden="true" className="size-4" /> Choose files</span>
          <span className="text-slate-600 dark:text-zinc-300">{files.length ? `${files.length} selected` : 'or drop them here'}</span>
          <input type="file" aria-label="Choose files" multiple accept={accept} className="sr-only" onChange={(event) => {
            stageFiles(Array.from(event.currentTarget.files));
            event.currentTarget.value = '';
          }} />
        </label>
        <button type="button" disabled={!files.length || Boolean(progress) || Boolean(target && !track)} onClick={uploadFiles} className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
          {progress ? `Uploading ${progress.current} of ${progress.total}…` : 'Upload to selected folder'}
        </button>
      </fieldset>
      {summary && (
        <div role="status" className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-zinc-700">
          {summary.added} uploaded · {summary.reused} already saved · {summary.failures.length} failed
          {summary.failures.length > 0 && (
            <ul className="mt-1 space-y-1 text-xs text-rose-700 dark:text-rose-300">
              {summary.failures.map(({ file, message }, index) => <li key={index}>{file.name} — {message}</li>)}
            </ul>
          )}
        </div>
      )}
    </FileManagerDialog>
  );
}
