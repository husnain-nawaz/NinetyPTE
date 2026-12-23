import { useEffect, useId, useRef, useState } from 'react';
import { MessagesSquare, X } from 'lucide-react';
import { getTawkChatUrl, SITE_SUPPORT_ENDPOINT } from '../../../../backend/shared/siteSupport.js';
import { fetchWithServiceRetry } from '../../utils/fetchWithServiceRetry';

export default function PublicSupportChat() {
  const [chatUrl, setChatUrl] = useState('');
  const [started, setStarted] = useState(false);
  const launcher = useRef(null);
  const dialog = useRef(null);
  const id = useId();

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

  if (!chatUrl) return null;

  return (
    <>
      <button ref={launcher} type="button" aria-label="Open live chat" aria-haspopup="dialog" aria-controls={id} title="Live chat"
        className="grid size-12 cursor-pointer place-items-center rounded-full bg-theme-primary text-theme-on-primary shadow-lg transition hover:bg-theme-primary-hover hover:text-theme-on-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary"
        onClick={() => { setStarted(true); dialog.current.showModal(); }}>
        <MessagesSquare aria-hidden="true" className="size-6" />
      </button>
      <dialog ref={dialog} id={id} aria-label="NinetyPTE live chat" onClose={() => launcher.current?.focus()}
        className="fixed inset-auto right-3 bottom-3 m-0 h-[min(36rem,calc(100dvh-1.5rem))] w-[min(25rem,calc(100vw-1.5rem))] max-w-none overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl open:flex open:flex-col backdrop:bg-black/20 sm:right-6 sm:bottom-6 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 dark:border-zinc-700">
          <h2 className="text-sm font-bold">NinetyPTE Support</h2>
          <form method="dialog">
            <button type="submit" aria-label="Close live chat" title="Close live chat" autoFocus
              className="grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800">
              <X aria-hidden="true" className="size-5" />
            </button>
          </form>
        </div>
        {started && <iframe title="NinetyPTE support conversation" src={chatUrl} referrerPolicy="origin" className="min-h-0 w-full flex-1 border-0" />}
      </dialog>
    </>
  );
}
