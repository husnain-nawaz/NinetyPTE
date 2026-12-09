import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getPublicCmsPagePath } from '../../../backend/shared/cmsPages.js';
import { normalizePageSeo } from '../../../backend/shared/pageSeo.js';
import { PageContentSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { applyPageHead } from '../power-seo/applyPageHead';
import { fetchPuckPage } from './puckPageApi';

const PuckPageContent = lazy(() => import('./PuckPageContent'));

export default function PublishedPageSections({ path: requestedPath, standalone = false, auditPreview = false }) {
  const path = getPublicCmsPagePath(requestedPath);
  const [result, setResult] = useState(null);
  const current = result?.path === path ? result : null;

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    fetchPuckPage(path, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setResult({ path, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ path, status: error.status || 500 });
    });
    return () => controller.abort();
  }, [path]);

  useEffect(() => {
    if (!path || !current) return;
    if (current.status && current.status !== 404) return;
    applyPageHead(path, normalizePageSeo(current.data?.root?.props?.seo) || {}, standalone && current.status === 404);
  }, [current, path, standalone]);

  const loading = <PageContentSkeleton label="Loading page sections" />;
  const hasPublishedSections = globalThis.document?.head.dataset.puckSectionsPath === path;
  if (path && !current && (standalone || hasPublishedSections)) return loading;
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
    <Suspense fallback={loading}>
      <div className="loading-reveal">
        <PuckPageContent data={current.data} />
      </div>
      {auditMarker}
    </Suspense>
  );
}
