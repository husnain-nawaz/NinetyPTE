import { useId } from 'react';
import { LANDING_SLUG_MAX_LENGTH, getManagedPermalink } from '../../../backend/shared/cmsPages.js';

export default function PermalinkField({ path, slug, onChange, published, editable, lockedReason = 'This page uses a built-in URL.' }) {
  const helpId = useId();
  const prefix = path.slice(0, path.lastIndexOf('/') + 1);
  const nextPath = editable ? getManagedPermalink(path, slug) : path;
  const changed = nextPath && nextPath !== path;

  return (
    <div className="min-w-0 space-y-1.5">
      {editable ? (
        <label className="block text-sm font-semibold">
          <span>Permalink</span>
          <span className="mt-1 flex min-w-0 items-center rounded-lg border border-slate-300 bg-white focus-within:ring-2 focus-within:ring-cyan-500 dark:border-zinc-700 dark:bg-zinc-950">
            <span className="shrink-0 ps-2.5 font-mono text-xs font-normal text-slate-500 dark:text-zinc-400">{prefix}</span>
            <input aria-label="URL slug" aria-describedby={helpId} aria-invalid={!nextPath || undefined}
              maxLength={LANDING_SLUG_MAX_LENGTH} value={slug} onChange={(event) => onChange(event.target.value.toLowerCase())}
              className="min-w-0 flex-1 bg-transparent py-2 pe-2 font-mono text-sm font-medium outline-none" />
          </span>
        </label>
      ) : (
        <div>
          <span className="text-sm font-semibold">Permalink</span>
          <p className="break-all font-mono text-xs text-slate-600 dark:text-zinc-300">{path}</p>
        </div>
      )}
      <p id={helpId} className={nextPath ? 'text-xs text-slate-600 dark:text-zinc-400' : 'text-xs text-rose-700 dark:text-rose-300'}>
        {!editable ? lockedReason : !nextPath ? 'Use letters, numbers, and single hyphens.'
          : changed && published ? 'Saving this URL creates a permanent redirect from the current address.'
            : changed ? 'This will be the page’s address when published.' : 'Edit the final part of the page’s address.'}
      </p>
    </div>
  );
}
