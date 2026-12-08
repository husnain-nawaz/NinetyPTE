import { lazy, Suspense, useEffect, useState } from 'react';
import { fetchPuckPage } from './puckPageApi';

const PuckPageContent = lazy(() => import('./PuckPageContent'));

export default function PublishedPageSections({ path }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchPuckPage(path, controller.signal).then((published) => {
      if (!controller.signal.aborted) setData(published);
    }).catch(() => {
      // The page's built-in content is still available when the CMS is unavailable.
    });
    return () => controller.abort();
  }, [path]);

  if (!data?.content?.length) return null;

  return (
    <Suspense fallback={null}>
      <PuckPageContent data={data} />
    </Suspense>
  );
}
