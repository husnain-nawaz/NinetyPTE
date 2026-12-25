import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export async function loadPdfDocument(source, signal) {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
  signal.throwIfAborted();
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({ ...source, canvasMaxAreaInBytes: 32_000_000, enableXfa: false });
  signal.addEventListener('abort', () => { void task.destroy().catch(() => {}); }, { once: true });
  return task.promise;
}
