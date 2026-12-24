import { X } from 'lucide-react';
import { DEFAULT_SITE_FAVICON_PATH, SITE_FAVICON_PATH } from '../../../backend/shared/siteFavicon.js';

export default function BrowserTabPreview({ title, iconSrc = `${SITE_FAVICON_PATH}?preview=1` }) {
  return (
    <section aria-label="Browser tab preview" className="mx-auto w-full min-w-0 max-w-md overflow-hidden rounded-xl border border-slate-200 text-start dark:border-zinc-700">
      <div className="flex items-end bg-slate-100 px-2 pt-2 dark:bg-zinc-800">
        <div title={title} className="flex h-9 w-64 max-w-full min-w-0 items-center gap-2 rounded-t-lg bg-white px-2.5 text-xs font-medium text-slate-800 dark:bg-zinc-950 dark:text-zinc-100">
          <img src={iconSrc} alt="" className="size-4 shrink-0 object-contain" onError={({ currentTarget }) => {
            if (currentTarget.getAttribute('src') !== DEFAULT_SITE_FAVICON_PATH) currentTarget.src = DEFAULT_SITE_FAVICON_PATH;
          }} />
          <span className="min-w-0 flex-1 truncate">{title}</span>
          <X aria-hidden="true" className="size-3.5 shrink-0 text-slate-500 dark:text-zinc-400" />
        </div>
      </div>
    </section>
  );
}
