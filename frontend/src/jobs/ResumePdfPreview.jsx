import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, LoaderCircle } from 'lucide-react';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

const pageButton = 'grid size-11 place-items-center rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-cyan-600 disabled:opacity-35';

export default function ResumePdfPreview({ url }) {
  const viewer = useRef(null);
  const canvas = useRef(null);
  const [pdf, setPdf] = useState(null);
  const [width, setWidth] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    let task;
    async function load() {
      const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
      if (!active) return;
      GlobalWorkerOptions.workerSrc = workerUrl;
      task = getDocument({ url, canvasMaxAreaInBytes: 32_000_000, enableXfa: false });
      const document = await task.promise;
      if (active) setPdf(document);
    }
    void load().catch(() => { if (active) setStatus('error'); });
    return () => {
      active = false;
      void task?.destroy().catch(() => {});
    };
  }, [url]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(viewer.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!pdf || !width) return;
    let active = true;
    let task;
    async function render() {
      setStatus('loading');
      const page = await pdf.getPage(pageNumber);
      if (!active) return;
      const original = page.getViewport({ scale: 1 });
      const scale = Math.min(
        width * Math.min(window.devicePixelRatio, 2) / original.width,
        8192 / Math.max(original.width, original.height),
        Math.sqrt(8_000_000 / (original.width * original.height)),
      );
      const viewport = page.getViewport({ scale });
      const surface = canvas.current;
      surface.width = Math.ceil(viewport.width);
      surface.height = Math.ceil(viewport.height);
      task = page.render({ canvas: surface, viewport });
      await task.promise;
      if (active) setStatus('ready');
    }
    void render().catch(() => { if (active) setStatus('error'); });
    return () => {
      active = false;
      task?.cancel();
    };
  }, [pdf, pageNumber, width]);

  function turnPage(nextPage) {
    viewer.current.scrollTop = 0;
    setPageNumber(nextPage);
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1">
        <div ref={viewer} role="region" aria-label="PDF page viewport" tabIndex={0}
          className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain bg-slate-100 p-2 [scrollbar-gutter:stable_both-edges] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-cyan-600 sm:p-3">
          <canvas ref={canvas} hidden={status !== 'ready'} role="img" aria-label={`PDF page ${pageNumber}`}
            className="mx-auto h-auto w-full bg-white shadow-sm ring-1 ring-slate-200" />
        </div>
        {status === 'loading' && <div role="status" className="absolute inset-0 grid place-items-center text-cyan-700">
          <LoaderCircle aria-hidden="true" className="size-6 animate-spin motion-reduce:animate-none" />
          <span className="sr-only">Loading PDF page</span>
        </div>}
        {status === 'error' && <p role="alert" className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-slate-700">
          Could not preview this PDF. Open it in a new tab to view the file.
        </p>}
      </div>
      {pdf?.numPages > 1 && <nav aria-label="PDF pages" className="flex shrink-0 items-center justify-center gap-2 border-t border-slate-200 bg-white">
        <button type="button" aria-label="Previous PDF page" disabled={pageNumber === 1} onClick={() => turnPage(pageNumber - 1)} className={pageButton}>
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <span aria-live="polite" className="min-w-16 text-center text-sm font-semibold tabular-nums">{pageNumber} / {pdf.numPages}</span>
        <button type="button" aria-label="Next PDF page" disabled={pageNumber === pdf.numPages} onClick={() => turnPage(pageNumber + 1)} className={pageButton}>
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </nav>}
    </div>
  );
}
