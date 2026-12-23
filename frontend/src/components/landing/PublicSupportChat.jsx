import { useEffect, useState } from 'react';
import { LoaderCircle, MessagesSquare } from 'lucide-react';
import { getTawkChatUrl, SITE_SUPPORT_ENDPOINT } from '../../../../backend/shared/siteSupport.js';
import { fetchWithServiceRetry } from '../../utils/fetchWithServiceRetry';

const buttonClass = 'grid size-12 place-items-center rounded-full bg-theme-primary text-theme-on-primary shadow-lg transition hover:bg-theme-primary-hover hover:text-theme-on-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary';
const widgetPosition = { position: 'bl', xOffset: 24, yOffset: 24 };
let widgetLoad;

function loadTawkWidget(chatUrl) {
  const src = chatUrl.replace('https://tawk.to/chat/', 'https://embed.tawk.to/');
  if (widgetLoad?.src === src) return widgetLoad.ready;
  if (widgetLoad) return Promise.reject(new Error('This page already loaded a different chat widget.'));

  const script = document.createElement('script');
  script.src = src;
  script.async = true;
  script.crossOrigin = 'anonymous';

  const ready = new Promise((resolve, reject) => {
    const fail = () => {
      window.clearTimeout(timeout);
      script.remove();
      widgetLoad = undefined;
      reject(new Error('Live chat did not load.'));
    };
    const timeout = window.setTimeout(fail, 10000);
    const onReady = () => {
      const widget = window.Tawk_API;
      if (typeof widget?.start !== 'function' || typeof widget.maximize !== 'function') return;
      window.clearTimeout(timeout);
      script.removeEventListener('error', fail);
      resolve(widget);
    };
    window.Tawk_LoadStart = new Date();
    window.Tawk_API = {
      autoStart: false,
      customStyle: { visibility: { desktop: widgetPosition, mobile: widgetPosition } },
      onBeforeLoad: onReady,
      onLoad: onReady,
    };
    script.addEventListener('error', fail, { once: true });
    document.head.append(script);
  });
  widgetLoad = { src, ready };
  return ready;
}

export default function PublicSupportChat() {
  const [chatUrl, setChatUrl] = useState('');
  const [status, setStatus] = useState('idle');
  const opening = status === 'loading' || status === 'open';

  useEffect(() => {
    const controller = new AbortController();
    fetchWithServiceRetry(SITE_SUPPORT_ENDPOINT, { cache: 'no-store', signal: controller.signal }, { timeoutMs: 10000 })
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => {
        if (!controller.signal.aborted && payload?.data?.isEnabled) {
          setChatUrl(getTawkChatUrl(payload.data.config?.chatUrl));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!opening || !chatUrl) return;
    let active = true;
    let showTimeout;
    const showFallback = () => { if (active) setStatus('fallback'); };
    const onMaximized = () => {
      window.clearTimeout(showTimeout);
      if (active) setStatus('open');
    };
    const ready = loadTawkWidget(chatUrl);
    ready.then((widget) => {
      if (!active) return;
      widget.onChatMaximized = onMaximized;
      showTimeout = window.setTimeout(showFallback, 8000);
      widget.start({ showWidget: true });
      widget.maximize();
      if (widget.isChatMaximized?.()) onMaximized();
    }).catch(showFallback);
    return () => {
      active = false;
      window.clearTimeout(showTimeout);
      ready.then((widget) => {
        if (widget.onChatMaximized === onMaximized) widget.onChatMaximized = undefined;
        widget.hideWidget?.();
        widget.shutdown?.();
      }, () => {});
    };
  }, [chatUrl, opening]);

  if (!chatUrl || status === 'open') return null;

  if (status === 'fallback') return (
    <a href={chatUrl} target="_blank" rel="noopener noreferrer" aria-label="Open live chat in a new tab" title="Open live chat in a new tab" className={buttonClass}>
      <MessagesSquare aria-hidden="true" className="size-6" />
    </a>
  );

  return (
    <button type="button" aria-label={opening ? 'Loading live chat' : 'Open live chat'} aria-busy={opening} disabled={opening}
      title="Live chat" className={`${buttonClass} enabled:cursor-pointer`} onClick={() => setStatus('loading')}>
      {opening ? <LoaderCircle aria-hidden="true" className="size-6 motion-safe:animate-spin" /> : <MessagesSquare aria-hidden="true" className="size-6" />}
    </button>
  );
}
