import { useEffect, useState } from 'react';
import { fetchResumeBlob } from '../../../frontend/src/jobs/jobApplicationApi';

export default function useFilePreviewSource(file, resourceMime, enabled = true) {
  const [result, setResult] = useState(null);
  const { url, resume } = file;
  const privateFile = Boolean(resume);
  const needsBlob = privateFile || Boolean(resourceMime);

  useEffect(() => {
    if (!enabled || !needsBlob) return;
    const request = new AbortController();
    let objectUrl;
    async function load() {
      let blob;
      if (privateFile) {
        blob = await fetchResumeBlob(url, request.signal);
      } else {
        const response = await fetch(url, { signal: request.signal });
        if (!response.ok) throw new Error('File unavailable');
        blob = await response.blob();
        // General downloads are served as binary attachments. Use a typed blob only in the preview viewer.
        blob = blob.slice(0, blob.size, resourceMime);
      }
      if (request.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setResult({ source: url, url: objectUrl });
    }
    void load().catch(() => {
      if (!request.signal.aborted) setResult({ source: url, error: true });
    });
    return () => {
      request.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [enabled, needsBlob, privateFile, resourceMime, url]);

  if (!enabled) return null;
  if (!needsBlob) return { url };
  return result?.source === url ? result : null;
}
