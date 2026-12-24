import { useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import ResumeZoomControls from './ResumeZoomControls';

function PdfCanvas({ pdf, pageNumber, width, onMeasure }) {
  const canvas = useRef(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    if (!width) return;
    let active = true;
    let task;
    async function render() {
      const page = await pdf.getPage(pageNumber);
      if (!active) return;
      const original = page.getViewport({ scale: 1 });
      onMeasure(original.width / original.height);
      setStatus('loading');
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
  }, [pdf, pageNumber, width, onMeasure]);

  return (
    <>
      <canvas ref={canvas} hidden={status !== 'ready'} role="img" aria-label={`PDF page ${pageNumber}`}
        className="absolute inset-0 size-full" />
      {status === 'error' && <p role="alert" className="absolute inset-0 grid place-items-center p-3 text-center text-sm text-slate-700">Could not preview this page.</p>}
    </>
  );
}

function PdfPage({ pdf, pageNumber, width, initialRatio, visible }) {
  const [aspectRatio, setAspectRatio] = useState(initialRatio);
  return (
    <div data-resume-page={pageNumber} style={{ aspectRatio }} className="relative bg-white shadow-sm ring-1 ring-slate-200 dark:ring-zinc-700">
      {visible && <PdfCanvas pdf={pdf} pageNumber={pageNumber} width={width} onMeasure={setAspectRatio} />}
    </div>
  );
}

export default function ResumePdfPreview({ url }) {
  const viewer = useRef(null);
  const [loadedPdf, setLoadedPdf] = useState(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [visiblePages, setVisiblePages] = useState(() => new Set());
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let task;
    async function load() {
      const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
      if (!active) return;
      GlobalWorkerOptions.workerSrc = workerUrl;
      task = getDocument({ url, canvasMaxAreaInBytes: 32_000_000, enableXfa: false });
      const pdf = await task.promise;
      const firstPage = await pdf.getPage(1);
      const { width, height } = firstPage.getViewport({ scale: 1 });
      if (active) setLoadedPdf({ pdf, aspectRatio: width / height });
    }
    void load().catch(() => { if (active) setError(true); });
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
    if (!loadedPdf) return;
    const root = viewer.current;
    // Reserve every page's space while rendering canvases only near the scroll viewport.
    const observer = new IntersectionObserver((entries) => {
      setVisiblePages((previous) => {
        const next = new Set(previous);
        for (const entry of entries) {
          const pageNumber = Number(entry.target.dataset.resumePage);
          if (entry.isIntersecting) next.add(pageNumber);
          else next.delete(pageNumber);
        }
        return next;
      });
    }, { root, rootMargin: '240px 0px' });
    root.querySelectorAll('[data-resume-page]').forEach((page) => observer.observe(page));
    return () => observer.disconnect();
  }, [loadedPdf]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1">
        <div ref={viewer} role="region" aria-label="PDF page viewport" tabIndex={0}
          className="absolute inset-0 overflow-auto overscroll-contain bg-slate-100 p-2 [scrollbar-gutter:stable_both-edges] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-cyan-600 sm:p-3 dark:bg-zinc-950">
          {loadedPdf && <div style={{ width: `${zoom}%` }} className="mx-auto space-y-3">
            {Array.from({ length: loadedPdf.pdf.numPages }, (_, index) => {
              const pageNumber = index + 1;
              return <PdfPage key={pageNumber} pdf={loadedPdf.pdf} pageNumber={pageNumber} width={width * zoom / 100}
                initialRatio={loadedPdf.aspectRatio} visible={visiblePages.has(pageNumber)} />;
            })}
          </div>}
        </div>
        {!loadedPdf && !error && <div role="status" className="absolute inset-0 grid place-items-center text-cyan-700 dark:text-zinc-200">
          <LoaderCircle aria-hidden="true" className="size-6 animate-spin motion-reduce:animate-none" />
          <span className="sr-only">Loading PDF</span>
        </div>}
        {error && <p role="alert" className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-slate-700 dark:text-zinc-300">
          Could not preview this PDF. Open it in a new tab to view the file.
        </p>}
      </div>
      <ResumeZoomControls zoom={zoom} onChange={setZoom} disabled={!loadedPdf || error} />
    </div>
  );
}
