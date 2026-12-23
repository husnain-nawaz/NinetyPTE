import { useEffect } from 'react';
import { getTawkChatUrl, SITE_SUPPORT_ENDPOINT } from '../../../../backend/shared/siteSupport.js';
import { fetchWithServiceRetry } from '../../utils/fetchWithServiceRetry';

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

export default function PublicSupportChat({ onReady }) {
  useEffect(() => {
    const controller = new AbortController();
    let pending;

    async function load() {
      const response = await fetchWithServiceRetry(SITE_SUPPORT_ENDPOINT, { cache: 'no-store', signal: controller.signal }, { timeoutMs: 10000 });
      if (!response.ok) return;
      const { data } = await response.json();
      const chatUrl = data?.isEnabled && getTawkChatUrl(data.config?.chatUrl);
      if (controller.signal.aborted || !chatUrl) return;

      pending = loadTawkWidget(chatUrl);
      if (!pending) return;
      const widget = await pending.ready;
      if (controller.signal.aborted) return;

      const { resumeVisible } = pending;
      if (resumeVisible !== null) {
        pending.resumeVisible = null;
        widget.start?.({ showWidget: resumeVisible });
      }
      onReady(resumeVisible ?? (widget.isChatHidden?.() !== true));
    }

    load().catch(() => {});
    return () => {
      controller.abort();
      onReady(false);
      pending?.ready.then((widget) => {
        pending.resumeVisible = widget.isChatHidden?.() !== true;
        widget.hideWidget?.();
        widget.shutdown?.();
      }).catch(() => {});
    };
  }, [onReady]);

  return null;
}
