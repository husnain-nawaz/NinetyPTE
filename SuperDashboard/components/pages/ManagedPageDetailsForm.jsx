import { useState } from 'react';
import { BLOG_PAGE_PREFIX, LANDING_NAME_MAX_LENGTH, LANDING_PAGE_PREFIX, LANDING_SLUG_MAX_LENGTH, LANDING_SLUG_PATTERN } from '../../../backend/shared/cmsPages.js';
import { SEO_LIMITS } from '../../../backend/shared/pageSeo.js';
import { createPuckPage, updateLandingPage } from '../../plugins/puck/puckPageApi';

const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-cyan-600 dark:border-zinc-700 dark:bg-zinc-950';

function suggestSlug(title) {
  return title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, LANDING_SLUG_MAX_LENGTH).replace(/-+$/, '');
}

export default function ManagedPageDetailsForm({ kind = 'landing', page, onSave, onCancel }) {
  const blog = kind === 'blog';
  const prefix = blog ? BLOG_PAGE_PREFIX : LANDING_PAGE_PREFIX;
  const [pageTitle, setPageTitle] = useState(page?.pageTitle ?? '');
  const [slug, setSlug] = useState(page?.path.slice(prefix.length) ?? '');
  const [manualSlug, setManualSlug] = useState(Boolean(page));
  const [seoTitle, setSeoTitle] = useState(page?.seoTitle ?? '');
  const [metaDescription, setMetaDescription] = useState(page?.metaDescription ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const details = { pageTitle, slug, seoTitle, metaDescription };
      const saved = await (page ? updateLandingPage(page.path, details, page.revision) : createPuckPage({ ...details, kind }));
      onSave(saved);
    } catch (failure) {
      setError(failure.message || 'The page could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form aria-labelledby="page-details-heading" onSubmit={save} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
      <div>
        <h2 id="page-details-heading" className="text-base font-bold">{page ? 'Page settings' : blog ? 'New blog post' : 'New public page'}</h2>
        {!page && <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">Create a draft, then build and publish it in Puck.</p>}
      </div>
      <fieldset disabled={busy} className="min-w-0 space-y-4 disabled:opacity-70">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="min-w-0 space-y-1 text-sm font-semibold">
            <span className="block">{blog ? 'Post title' : 'Page name'}</span>
            <input required maxLength={LANDING_NAME_MAX_LENGTH} value={pageTitle} placeholder="PTE preparation guide" className={INPUT}
              onChange={(event) => {
                setPageTitle(event.target.value);
                if (!manualSlug) setSlug(suggestSlug(event.target.value));
              }}
            />
          </label>
          <label className="min-w-0 space-y-1 text-sm font-semibold">
            <span className="block">{blog ? 'Post URL' : 'Page URL'}</span>
            <span className="flex items-center rounded-lg border border-slate-300 focus-within:ring-2 focus-within:ring-cyan-500 dark:border-zinc-700">
              <span className="shrink-0 pl-3 font-mono text-xs text-slate-500 dark:text-zinc-400">{prefix}</span>
              <input required pattern={LANDING_SLUG_PATTERN} maxLength={LANDING_SLUG_MAX_LENGTH} value={slug} placeholder="pte-prep-guide"
                aria-describedby="page-url-help" className="min-w-0 flex-1 rounded-lg bg-transparent py-2 pr-3 pl-1 font-mono text-sm outline-none"
                onChange={(event) => {
                  setManualSlug(Boolean(event.target.value));
                  setSlug(event.target.value.toLowerCase());
                }}
              />
            </span>
            <span id="page-url-help" className="block text-xs font-normal text-slate-600 dark:text-zinc-400">
              {page?.status === 'published' ? 'Changing the URL creates a permanent redirect from the current address.' : 'Use lowercase letters, numbers, and hyphens.'}
            </span>
          </label>
        </div>
        <label className="block space-y-1 text-sm font-semibold">
          <span>Browser tab and search title <span className="font-normal text-slate-500 dark:text-zinc-400">(optional)</span></span>
          <input maxLength={SEO_LIMITS.title} value={seoTitle} onChange={(event) => setSeoTitle(event.target.value)} placeholder={pageTitle || 'Page name'} className={INPUT} />
        </label>
        <label className="block space-y-1 text-sm font-semibold">
          <span>Meta description <span className="font-normal text-slate-500 dark:text-zinc-400">(optional)</span></span>
          <textarea rows={3} maxLength={SEO_LIMITS.description} value={metaDescription} onChange={(event) => setMetaDescription(event.target.value)} className={INPUT} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-400">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-cyan-700 px-3 py-2 text-sm font-bold text-white hover:bg-cyan-800 disabled:cursor-wait disabled:opacity-60">
          {busy ? 'Saving…' : page ? 'Save settings' : 'Create draft and open Puck'}
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className="cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800">Cancel</button>
      </div>
    </form>
  );
}
