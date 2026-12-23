import { SITE_FAVICON_PATH } from '../../../backend/shared/siteFavicon.js';

export default function BrowserTabPreview({ title, description, iconSrc = SITE_FAVICON_PATH }) {
  return (
    <section aria-label="Browser tab preview" className="min-w-0 overflow-hidden rounded-xl border border-slate-200 text-start dark:border-zinc-700">
      <div className="bg-slate-200 px-2.5 pt-2 dark:bg-zinc-800">
        <div title={title} tabIndex={0} className="flex min-w-0 max-w-80 items-center gap-2 rounded-t-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:bg-zinc-950 dark:text-zinc-100">
          <img src={iconSrc} alt="" className="size-4 shrink-0 object-contain" />
          <span className="truncate">{title}</span>
        </div>
      </div>
      {description && <div className="space-y-1 bg-white p-2.5 text-xs text-slate-700 dark:bg-zinc-950 dark:text-zinc-300">
        <p className="break-words font-semibold">{title}</p>
        <p className="break-words">{description}</p>
        <p className="text-slate-500 dark:text-zinc-400">Search engines can use the meta description in search results.</p>
      </div>}
    </section>
  );
}
