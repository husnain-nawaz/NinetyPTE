import { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { getTawkChatUrl, SITE_SUPPORT_ENDPOINT } from '../../../../backend/shared/siteSupport.js';
import { fetchWithServiceRetry } from '../../utils/fetchWithServiceRetry';

const WIDGET_LOAD_GRACE_MS = 5000;
let widgetLoad;

function loadTawkWidget(chatUrl) {
  const src = chatUrl.replace('https://tawk.to/chat/', 'https://embed.tawk.to/');
  if (widgetLoad) return widgetLoad.src === src ? widgetLoad : null;

  const script = document.createElement('script');
  script.src = src;
  script.async = true;
  script.crossOrigin = 'anonymous';

  const ready = new Promise((resolve, reject) => {
    const fail = () => {
      script.remove();
      widgetLoad = undefined;
      reject(new Error('The tawk.to embed did not load.'));
    };
    window.Tawk_API = {
      onLoad() {
        script.removeEventListener('error', fail);
        resolve(window.Tawk_API);
      },
    };
    window.Tawk_LoadStart = new Date();
    script.addEventListener('error', fail, { once: true });
    document.head.append(script);
  });
  widgetLoad = { src, ready, resumeVisible: null };
  return widgetLoad;
}

export default function PublicSupportChat() {
  const { pathname } = useLocation();
  const [showContactLink, setShowContactLink] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let pending;
    let fallbackTimer;

    async function load() {
      const response = await fetchWithServiceRetry(SITE_SUPPORT_ENDPOINT, { cache: 'no-store', signal: controller.signal }, { timeoutMs: 10000 });
      if (!response.ok) return;
      const { data } = await response.json();
      const chatUrl = data?.isEnabled && getTawkChatUrl(data.config?.chatUrl);
      if (controller.signal.aborted || !chatUrl) return;

      pending = loadTawkWidget(chatUrl);
      if (!pending) {
        setShowContactLink(true);
        return;
      }

      fallbackTimer = window.setTimeout(() => setShowContactLink(true), WIDGET_LOAD_GRACE_MS);
      try {
        const widget = await pending.ready;
        if (controller.signal.aborted) return;

        const { resumeVisible } = pending;
        if (resumeVisible !== null) {
          pending.resumeVisible = null;
          widget.start?.({ showWidget: resumeVisible });
        }
        setShowContactLink(false);
      } catch {
        if (!controller.signal.aborted) setShowContactLink(true);
      } finally {
        window.clearTimeout(fallbackTimer);
      }
    }

    load().catch(() => {});
    return () => {
      controller.abort();
      window.clearTimeout(fallbackTimer);
      pending?.ready.then((widget) => {
        pending.resumeVisible = widget.isChatHidden?.() !== true;
        widget.hideWidget?.();
        widget.shutdown?.();
      }).catch(() => {});
    };
  }, []);

  if (pathname !== '/' || !showContactLink) return null;

  return (
    <Link
      to="/contact-us#support-query"
      aria-label="Contact support"
      title="Contact support"
      className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 grid size-14 place-items-center rounded-full bg-cyan-700 text-white shadow-lg hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 sm:right-6 sm:bottom-6"
    >
      <MessageCircle aria-hidden="true" className="size-6" />
    </Link>
  );
}
