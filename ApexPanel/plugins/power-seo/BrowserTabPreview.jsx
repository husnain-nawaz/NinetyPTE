import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Globe2, MoreVertical, Plus, RotateCw, X } from 'lucide-react';
import { DEFAULT_SITE_FAVICON_PATH, SITE_FAVICON_PATH } from '../../../backend/shared/siteFavicon.js';

export default function BrowserTabPreview({ title, address, iconSrc = `${SITE_FAVICON_PATH}?preview=1` }) {
  const labelRef = useRef(null);
  const [titleClipped, setTitleClipped] = useState(false);

  useLayoutEffect(() => {
    if (!address) return undefined;
    const label = labelRef.current;
    const measure = () => setTitleClipped(label.scrollWidth > label.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(label);
    return () => observer.disconnect();
  }, [address, title]);

  return (
    <section aria-label="Browser tab preview" className={`mx-auto w-full min-w-0 overflow-hidden rounded-xl border border-slate-200 text-start dark:border-zinc-700 ${address ? 'max-w-3xl bg-white shadow-sm dark:bg-zinc-950' : 'max-w-md'}`}>
      <div className="flex items-end bg-slate-100 px-2 pt-2 dark:bg-zinc-800">
        <div title={title} className={`flex h-9 max-w-full min-w-0 items-center gap-2 rounded-t-lg bg-white px-2.5 text-xs font-medium text-slate-800 dark:bg-zinc-950 dark:text-zinc-100 ${address ? 'w-full max-w-sm' : 'w-64'}`}>
          <img src={iconSrc} alt="" className="size-4 shrink-0 object-contain" onError={({ currentTarget }) => {
            if (currentTarget.getAttribute('src') !== DEFAULT_SITE_FAVICON_PATH) currentTarget.src = DEFAULT_SITE_FAVICON_PATH;
          }} />
          <span ref={labelRef} aria-hidden={address && titleClipped ? true : undefined} className="min-w-0 flex-1 truncate">{title}</span>
          <X aria-hidden="true" className="size-3.5 shrink-0 text-slate-500 dark:text-zinc-400" />
        </div>
        {address && <Plus aria-hidden="true" className="m-2.5 size-4 shrink-0 text-slate-500 dark:text-zinc-400" />}
      </div>
      {address && <>
        <div className="flex min-w-0 items-center gap-2 px-2.5 py-2.5 sm:gap-3 sm:px-3">
          <div aria-hidden="true" className="flex shrink-0 items-center gap-1.5 text-slate-500 sm:gap-2.5 dark:text-zinc-400">
            <ArrowLeft className="size-3.5" />
            <ArrowRight className="size-3.5" />
            <RotateCw className="size-3.5" />
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-slate-100 px-2.5 py-1.5 text-xs text-slate-800 dark:bg-zinc-800 dark:text-zinc-100">
            <Globe2 aria-hidden="true" className="size-3.5 shrink-0 text-slate-500 dark:text-zinc-400" />
            <p className="min-w-0 [overflow-wrap:anywhere]"><span className="sr-only">Page address </span>{address}</p>
          </div>
          <MoreVertical aria-hidden="true" className="size-4 shrink-0 text-slate-500 dark:text-zinc-400" />
        </div>
        {titleClipped && <p className="border-t border-slate-200 px-3 py-2 text-xs text-slate-700 [overflow-wrap:anywhere] dark:border-zinc-800 dark:text-zinc-200">
          <span className="sr-only">Full tab title </span>{title}
        </p>}
      </>}
    </section>
  );
}
