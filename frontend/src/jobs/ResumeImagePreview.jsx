import { useEffect, useRef, useState } from 'react';
import ResumeZoomControls from './ResumeZoomControls';

export default function ResumeImagePreview({ url, name }) {
  const frame = useRef(null);
  const viewer = useRef(null);
  const [viewport, setViewport] = useState(null);
  const [image, setImage] = useState(null);
  const [zoom, setZoom] = useState(100);
  const [error, setError] = useState(false);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setViewport({ width: viewer.current.clientWidth, height: entry.contentRect.height });
    });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  const fit = image && viewport ? Math.min(1, viewport.width / image.width, viewport.height / image.height) : 0;
  const width = image ? image.width * fit * zoom / 100 : 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1 bg-slate-100 dark:bg-zinc-950">
        <div ref={frame} className="absolute inset-2 sm:inset-3">
          <div ref={viewer} role="region" aria-label="CV image viewport" tabIndex={0}
            className="size-full overflow-auto overscroll-contain [scrollbar-gutter:stable_both-edges] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-cyan-600">
            {error ? <p role="alert" className="p-4 text-center text-sm text-slate-700 dark:text-zinc-300">Could not preview this image.</p>
              : <div className="grid min-h-full w-max min-w-full place-items-center">
                <img src={url} alt={name} style={{ width }} className="h-auto max-w-none"
                  onLoad={(event) => setImage({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
                  onError={() => setError(true)} />
              </div>}
          </div>
        </div>
      </div>
      <ResumeZoomControls zoom={zoom} onChange={setZoom} disabled={!image || error} />
    </div>
  );
}
