import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getLandingPagePath, getLandingPageSeo, getPublicCmsPagePath } from '../../../backend/shared/cmsPages.js';
import { normalizePageSeo } from '../../../backend/shared/pageSeo.js';
import { applyPageHead } from '../power-seo/applyPageHead';
import { isSeoDraftPreview } from '../power-seo/auditPreview';
import { fetchPuckPage } from './puckPageApi';

const PuckPageContent = lazy(() => import('./PuckPageContent'));

export default function PublishedPageSections({ path: requestedPath, standalone = false, auditPreview = false }) {
  const path = getPublicCmsPagePath(requestedPath);
  const editor = standalone && isSeoDraftPreview(auditPreview);
  const [result, setResult] = useState(null);
  const current = result?.path === path ? result : null;

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    fetchPuckPage(path, { signal: controller.signal, editor }).then((data) => {
      if (!controller.signal.aborted) setResult({ path, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ path, status: error.status || 500 });
    });
    return () => controller.abort();
  }, [editor, path]);

  useEffect(() => {
    if (!path || !current) return;
    if (current.status && current.status !== 404) return;
    const seo = normalizePageSeo(getLandingPagePath(path) ? getLandingPageSeo(current.data) : current.data?.root?.props?.seo) || {};
    applyPageHead(path, seo, editor || (standalone && current.status === 404));
  }, [current, editor, path, standalone]);

  const loading = <p role="status" className="sr-only">Loading page…</p>;
  if (standalone && path && !current) return loading;
  if (standalone && !current?.data?.content?.length) {
    const unavailable = current?.status && current.status !== 404;
    return (
      <div className="mx-auto max-w-5xl px-5 py-12">
        <h1 className="text-2xl font-bold">{unavailable ? 'Page temporarily unavailable' : 'Page not found'}</h1>
        <Link to="/" className="mt-3 inline-block font-semibold underline">Go to the home page</Link>
        {auditPreview && <span hidden data-power-seo-page="unavailable" />}
      </div>
    );
  }

  const auditMarker = auditPreview && current && (
    <span hidden data-power-seo-page={current.status ? 'unavailable' : 'ready'} />
  );
  if (!current?.data?.content?.length) return auditMarker || null;

  return (
    <Suspense fallback={standalone ? loading : null}>
      <PuckPageContent data={current.data} />
      {auditMarker}
    </Suspense>
  );
}
