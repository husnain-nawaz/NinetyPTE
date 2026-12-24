import { useEffect } from 'react';
import { getTawkChatUrl, SITE_SUPPORT_ENDPOINT } from '../../../../backend/shared/siteSupport.js';
import { fetchWithServiceRetry } from '../../utils/fetchWithServiceRetry';
import './publicSupportChat.css';

let widgetLoad;
const ATTENTION_GRABBER_STYLESHEET = 'link[rel="stylesheet"][href^="https://embed.tawk.to/"][href$="/bubble-widget.css"]';

function hideAttentionGrabber(event) {
  const frame = event.target;
  if (!(frame instanceof HTMLIFrameElement) || frame.getAttribute('src') !== 'about:blank') return;
  // Tawk gives its launcher and Attention Grabber the same title. Each has its own stylesheet.
  setTimeout(() => {
    if (!frame.contentDocument?.querySelector(ATTENTION_GRABBER_STYLESHEET)) return;
    frame.setAttribute('data-ninetypte-tawk-attention-grabber', '');
    frame.inert = true;
  }, 0);
}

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
  useEffect(() => {
    const controller = new AbortController();
    let pending;
    document.addEventListener('load', hideAttentionGrabber, true);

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
    }

    load().catch(() => {});
    return () => {
      controller.abort();
      document.removeEventListener('load', hideAttentionGrabber, true);
      pending?.ready.then((widget) => {
        pending.resumeVisible = widget.isChatHidden?.() !== true;
        widget.hideWidget?.();
        widget.shutdown?.();
      }).catch(() => {});
    };
  }, []);

  return null;
}
