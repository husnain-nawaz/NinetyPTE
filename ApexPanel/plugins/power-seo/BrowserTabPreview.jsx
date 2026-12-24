import { X } from 'lucide-react';
import { DEFAULT_SITE_FAVICON_PATH, SITE_FAVICON_PATH } from '../../../backend/shared/siteFavicon.js';

export default function BrowserTabPreview({ title, address, description, iconSrc = `${SITE_FAVICON_PATH}?preview=1` }) {
  const favicon = (
    <img src={iconSrc} alt="" className="size-4 shrink-0 object-contain" onError={({ currentTarget }) => {
      if (currentTarget.getAttribute('src') !== DEFAULT_SITE_FAVICON_PATH) currentTarget.src = DEFAULT_SITE_FAVICON_PATH;
    }} />
  );

  if (address) {
    return (
      <section aria-label="Browser tab preview" className="mx-auto w-full min-w-0 max-w-sm text-start">
        <div aria-hidden="true" className="flex rounded-t-xl border border-slate-200 bg-slate-100 px-2 pt-2 dark:border-zinc-700 dark:bg-zinc-800">
          <div className="flex h-8 w-64 min-w-0 items-center gap-2 rounded-t-lg bg-white px-2.5 text-xs text-slate-800 dark:bg-zinc-950 dark:text-zinc-100">
            {favicon}
            <span className="min-w-0 flex-1 truncate">{title}</span>
            <X className="size-3 shrink-0 text-slate-500 dark:text-zinc-400" />
          </div>
        </div>
        <div className="ml-2 mt-1 w-80 max-w-[calc(100%-1rem)] rounded-xl border border-slate-200 bg-white p-3.5 shadow-md [overflow-wrap:anywhere] dark:border-zinc-700 dark:bg-zinc-900">
          <p className="text-sm font-semibold leading-snug text-slate-900 dark:text-zinc-100">{title}</p>
          <p title={address} className="mt-1 text-xs text-slate-600 dark:text-zinc-400">{new URL(address).host}</p>
          {description && <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-zinc-200">{description}</p>}
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Browser tab preview" className="mx-auto w-full min-w-0 max-w-md overflow-hidden rounded-xl border border-slate-200 text-start dark:border-zinc-700">
      <div className="flex items-end bg-slate-100 px-2 pt-2 dark:bg-zinc-800">
        <div title={title} className="flex h-9 w-64 max-w-full min-w-0 items-center gap-2 rounded-t-lg bg-white px-2.5 text-xs font-medium text-slate-800 dark:bg-zinc-950 dark:text-zinc-100">
          {favicon}
          <span className="min-w-0 flex-1 truncate">{title}</span>
          <X aria-hidden="true" className="size-3.5 shrink-0 text-slate-500 dark:text-zinc-400" />
        </div>
      </div>
    </section>
  );
}
