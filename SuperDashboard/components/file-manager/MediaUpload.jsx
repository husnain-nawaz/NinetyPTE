import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { notify } from '../../../frontend/src/notifications';
import { uploadMediaFile } from '../../services/superAdminApi';
import { MEDIA_TYPES } from './fileManagerMedia';

const ACCEPTED_MEDIA = Object.values(MEDIA_TYPES).map(({ accept }) => accept).join(',');

export default function MediaUpload({ onComplete }) {
  const [progress, setProgress] = useState(null);
  const [summary, setSummary] = useState(null);
  const uploadingRef = useRef(false);

  const uploadFiles = async (files) => {
    if (uploadingRef.current || !files.length) return;
    uploadingRef.current = true;
    setSummary(null);
    let added = 0;
    let reused = 0;
    const failures = [];
    try {
      for (const [index, file] of files.entries()) {
        setProgress({ current: index + 1, total: files.length });
        try {
          const result = await uploadMediaFile(file);
          if (result.reused) reused += 1;
          else added += 1;
        } catch (error) {
          failures.push(`${file.name} — ${error.message || 'Upload failed.'}`);
        }
      }
      setSummary({ added, reused, failures });
      if (added > 0) {
        notify.created(`Uploaded ${added} ${added === 1 ? 'file' : 'files'} to File Manager.`, { recordAdmin: true, section: 'File Manager' });
      }
      if (added || reused) onComplete();
    } finally {
      uploadingRef.current = false;
      setProgress(null);
    }
  };

  return (
    <div className="space-y-2">
      <label
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          uploadFiles(Array.from(event.dataTransfer.files));
        }}
        className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-dashed border-cyan-400/60 bg-cyan-50/60 px-4 py-4 text-sm focus-within:ring-2 focus-within:ring-cyan-500 dark:bg-cyan-950/20"
      >
        <span className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-3.5 py-2 text-xs font-semibold text-white">
          <Upload aria-hidden="true" className="size-4" /> Upload media
        </span>
        <span role="status" className="text-slate-600 dark:text-zinc-300">
          {progress ? `Uploading ${progress.current} of ${progress.total}…` : 'Choose or drop images, audio or MP4/WebM videos. Up to 8 MB per file.'}
        </span>
        <input
          aria-label="Upload images, audio or videos"
          type="file"
          multiple
          accept={ACCEPTED_MEDIA}
          className="sr-only"
          disabled={Boolean(progress)}
          onChange={(event) => {
            const input = event.currentTarget;
            const files = Array.from(input.files || []);
            input.value = '';
            uploadFiles(files);
          }}
        />
      </label>
      {summary && (
        <div role="status" className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-zinc-700">
          {summary.added} uploaded · {summary.reused} already saved · {summary.failures.length} failed
          {summary.failures.length > 0 && (
            <ul className="mt-1 space-y-1 text-xs text-rose-700 dark:text-rose-300">
              {summary.failures.map((failure, index) => <li key={index}>{failure}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
