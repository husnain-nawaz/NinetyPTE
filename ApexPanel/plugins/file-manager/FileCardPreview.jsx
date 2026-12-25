import { useEffect, useRef, useState } from 'react';
import { AudioLines, File, FileImage, FileText, Film } from 'lucide-react';
import { loadPdfDocument } from '../../../frontend/src/utils/pdfDocument';
import { resourcePreviewMime } from './fileManagerMedia';
import useFilePreviewSource from './useFilePreviewSource';

const FILE_TYPES = {
  image: { label: 'Image', Icon: FileImage },
  question_audio: { label: 'Audio', Icon: AudioLines },
  video: { label: 'Video', Icon: Film },
  pdf: { label: 'PDF', Icon: FileText },
  resource: { label: 'File', Icon: File },
};

function PdfThumbnail({ url }) {
  const canvas = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    let renderTask;
    async function render() {
      const pdf = await loadPdfDocument({ url }, request.signal);
      const page = await pdf.getPage(1);
      if (request.signal.aborted) return;
      const original = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(360 / original.width, 216 / original.height) });
      const surface = canvas.current;
      surface.width = Math.ceil(viewport.width);
      surface.height = Math.ceil(viewport.height);
      renderTask = page.render({ canvas: surface, viewport });
      await renderTask.promise;
      if (!request.signal.aborted) setReady(true);
    }
    // Keep the PDF icon if the first page cannot be rendered.
    void render().catch(() => {}).finally(() => request.abort());
    return () => {
      renderTask?.cancel();
      request.abort();
    };
  }, [url]);

  return <canvas ref={canvas} hidden={!ready} className="media-card-thumbnail" />;
}

export default function FileCardPreview({ file, target }) {
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [audioOnly, setAudioOnly] = useState(false);
  const resourceMime = resourcePreviewMime(file);
  const mime = resourceMime || file.mimeType;
  const type = mime === 'application/pdf' ? 'pdf'
    : resourceMime ? { image: 'image', audio: 'question_audio', video: 'video' }[mime.split('/')[0]]
      : file.purpose;
  const hasThumbnail = !file.purging && ['image', 'video', 'pdf'].includes(type);
  const source = useFilePreviewSource(file, resourceMime, hasThumbnail && visible);
  const { Icon, label } = FILE_TYPES[audioOnly ? 'question_audio' : type];

  useEffect(() => {
    if (!hasThumbnail) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setVisible(true);
      observer.disconnect();
    }, { rootMargin: '100px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [target, hasThumbnail]);

  return (
    <div className="media-card-visual" aria-hidden="true">
      <span className="media-card-type"><Icon className="size-4" />{label}</span>
      {source?.url && type === 'image' && (
        <img src={source.url} alt="" className="media-card-thumbnail" hidden={!ready}
          onLoad={() => setReady(true)} onError={() => setReady(false)} />
      )}
      {source?.url && type === 'video' && !audioOnly && (
        <video src={source.url} muted playsInline preload="auto" className="media-card-thumbnail" hidden={!ready}
          onLoadedMetadata={(event) => { if (!event.currentTarget.videoWidth) setAudioOnly(true); }}
          onLoadedData={() => setReady(true)} onError={() => setReady(false)} />
      )}
      {source?.url && type === 'pdf' && <PdfThumbnail key={source.url} url={source.url} />}
    </div>
  );
}
