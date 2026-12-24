import { useEffect, useState } from 'react';
import { LoadingSkeleton, Shimmer } from '../components/common/LoadingSkeleton';
import { fetchResumeBlob } from './jobApplicationApi';
import ResumeImagePreview from './ResumeImagePreview';
import ResumePdfPreview from './ResumePdfPreview';

export default function PrivateResumePreview({ file }) {
  const [result, setResult] = useState(null);
  const preview = result?.source === file.url ? result : null;
  useEffect(() => {
    const request = new AbortController();
    let url;
    fetchResumeBlob(file.url, request.signal).then((blob) => {
      if (request.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setResult({ source: file.url, url, type: blob.type });
    }).catch((error) => {
      if (!request.signal.aborted) setResult({ source: file.url, error: error.message });
    });
    return () => {
      request.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [file.url]);
  const pdf = (file.mimeType || preview?.type) === 'application/pdf';
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-zinc-700 dark:bg-zinc-950">
        {!preview ? <LoadingSkeleton label="Loading CV preview" className="absolute inset-0 grid place-items-center"><Shimmer className="h-8 w-24" /></LoadingSkeleton>
          : preview.error ? <p role="alert" className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-rose-700 dark:text-rose-300">{preview.error}</p>
            : pdf ? <ResumePdfPreview key={preview.url} url={preview.url} />
              : <ResumeImagePreview key={preview.url} url={preview.url} name={file.name} />}
      </div>
      {pdf && preview?.url && <a href={preview.url} target="_blank" rel="noopener noreferrer" className="shrink-0 self-start rounded py-1 text-sm font-semibold text-teal-800 underline focus-visible:outline-2 focus-visible:outline-teal-600 dark:text-teal-300">Open PDF in a new tab</a>}
    </div>
  );
}
