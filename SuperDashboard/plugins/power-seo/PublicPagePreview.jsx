import { useEffect, useRef } from 'react';
import { SEO_PREVIEW_PARAM } from './auditPreview';

export default function PublicPagePreview({ path, onReady, onError, draft = false, visible = false, style }) {
  const preview = useRef(null);

  useEffect(() => {
    function stop() {
      clearInterval(poll);
      clearTimeout(timeout);
    }
    const poll = setInterval(() => {
      const pageDocument = preview.current?.contentDocument;
      const main = pageDocument?.querySelector('#root main');
      const state = main?.querySelector('[data-power-seo-page]')?.dataset.powerSeoPage;
      if (!state) return;

      stop();
      if (state === 'unavailable' || pageDocument.location.pathname !== path) {
        onError('The page preview could not be loaded completely.');
      } else {
        onReady(pageDocument, main);
      }
    }, 150);

    const timeout = setTimeout(() => {
      stop();
      onError('The page preview timed out.');
    }, 15000);
    return stop;
  }, [draft, onError, onReady, path]);

  return (
    <iframe
      ref={preview}
      title={visible ? 'Responsive page preview' : 'Page for SEO analysis'}
      src={`${path}?${SEO_PREVIEW_PARAM}=${draft ? 'draft' : '1'}`}
      sandbox="allow-same-origin allow-scripts"
      className={visible ? 'block border-0 bg-white' : undefined}
      hidden={!visible}
      style={style}
    />
  );
}
