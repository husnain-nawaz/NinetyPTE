import { useCallback, useEffect, useState } from 'react';
import PublicPagePreview from './PublicPagePreview';
import { readSeoSnapshot } from './seoInspection';

export default function PageAuditRunner({ path, draft, auditId, onRender, onFinish }) {
  const [publicResponse, setPublicResponse] = useState(null);

  useEffect(() => {
    if (draft) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      onFinish({ error: 'The public URL took too long to respond.' });
    }, 10000);

    async function checkPublicUrl() {
      const started = performance.now();
      try {
        const response = await fetch(path, { method: 'HEAD', cache: 'no-store', credentials: 'omit', redirect: 'manual', signal: controller.signal });
        if (controller.signal.aborted) return;
        if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) {
          onFinish({ error: 'This URL redirects. Select its destination page to run an audit.' });
        } else if (!response.ok) {
          onFinish({ error: `The public URL returned HTTP ${response.status}.` });
        } else {
          setPublicResponse({
            status: response.status,
            robots: response.headers.get('X-Robots-Tag'),
            responseTime: Math.round(performance.now() - started),
          });
          onRender();
        }
      } catch {
        if (!controller.signal.aborted) onFinish({ error: 'Could not reach the public URL.' });
      } finally {
        clearTimeout(timeout);
      }
    }

    checkPublicUrl();
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [draft, onFinish, onRender, path]);

  const ready = useCallback((document, main) => {
    try {
      const snapshot = readSeoSnapshot(document, main);
      if (publicResponse) {
        snapshot.statusCode = publicResponse.status;
        snapshot.responseTime = publicResponse.responseTime;
        if (publicResponse.robots) {
          snapshot.robots = [...new Set([snapshot.robots, publicResponse.robots].filter(Boolean))].join(', ');
        }
      } else {
        // The draft preview response does not represent a public URL.
        delete snapshot.statusCode;
      }
      onFinish({ snapshot });
    } catch {
      onFinish({ error: 'Could not analyze the rendered page.' });
    }
  }, [onFinish, publicResponse]);
  const fail = useCallback((message) => onFinish({ error: message }), [onFinish]);

  if (!draft && !publicResponse) return null;
  return <PublicPagePreview path={path} draft={draft} auditId={auditId} onReady={ready} onError={fail} />;
}
