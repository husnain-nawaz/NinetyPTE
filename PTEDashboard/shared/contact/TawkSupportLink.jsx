import { useEffect, useState } from 'react';
import { getTawkChatUrl, SITE_SUPPORT_ENDPOINT } from '../../../backend/shared/siteSupport.js';

export default function TawkSupportLink({ className = 'font-semibold underline', children = 'Open Tawk support chat' }) {
  const [chatUrl, setChatUrl] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(SITE_SUPPORT_ENDPOINT, { cache: 'no-store', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(payload => {
        if (controller.signal.aborted) return;
        const config = payload?.data;
        setChatUrl(config?.isEnabled ? getTawkChatUrl(config.config?.chatUrl) : '');
      })
      .catch(() => { if (!controller.signal.aborted) setChatUrl(''); });
    return () => controller.abort();
  }, []);

  if (chatUrl === null) return <span role="status" className="text-xs text-slate-600 dark:text-slate-300">Loading support chat…</span>;
  if (!chatUrl) return <span className="text-xs text-slate-600 dark:text-slate-300">Support chat is currently unavailable.</span>;
  return <a href={chatUrl} target="_blank" rel="noreferrer" className={className}>{children}</a>;
}
