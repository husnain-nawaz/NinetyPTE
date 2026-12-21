import { useEffect, useRef } from 'react';
import { SEO_PREVIEW_PARAM } from './auditPreview';

export default function PublicPagePreview({ path, onReady, onError, draft = false, visible = false, style, auditId }) {
  const preview = useRef(null);
  const auditing = auditId !== undefined;

  useEffect(() => {
    let readyMarker;
    let readySince;
    function stop() {
      clearInterval(poll);
      clearTimeout(timeout);
    }
    const poll = setInterval(() => {
      const pageDocument = preview.current?.contentDocument;
      const main = pageDocument?.querySelector('#root main');
      const marker = main?.querySelector('[data-power-seo-page]');
      const state = marker?.dataset.powerSeoPage;
      if (!state) return;

      if (state === 'unavailable' || pageDocument.location.pathname !== path) {
        stop();
        onError('The page preview could not be loaded completely.');
        return;
      }
      if (auditing) {
        // The CMS marker can appear while the main route is still loading.
        if (main.querySelector('[role="status"][aria-label="Loading"]')) {
          readyMarker = undefined;
          return;
        }
        if (readyMarker !== marker) {
          readyMarker = marker;
          readySince = performance.now();
        }
        if (performance.now() - readySince < 300) return;
      }
      stop();
      onReady(pageDocument, main);
    }, 150);

    const timeout = setTimeout(() => {
      stop();
      onError('The page preview timed out.');
    }, 15000);
    return stop;
  }, [auditing, draft, onError, onReady, path]);

  const query = new URLSearchParams({ [SEO_PREVIEW_PARAM]: draft ? 'draft' : '1' });
  if (auditing) query.set('audit', auditId);

  return (
    <iframe
      ref={preview}
      title={visible ? 'Responsive page preview' : 'Page for SEO analysis'}
      src={`${path}?${query}`}
      sandbox="allow-same-origin allow-scripts"
      className={auditing ? 'pointer-events-none fixed right-full top-0 h-[900px] w-[1440px] border-0 opacity-0' : visible ? 'block border-0 bg-white' : undefined}
      aria-hidden={auditing || undefined}
      tabIndex={auditing ? -1 : undefined}
      hidden={!visible && !auditing}
      style={style}
    />
  );
}
