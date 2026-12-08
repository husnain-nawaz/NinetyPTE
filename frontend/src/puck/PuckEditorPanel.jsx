import { cloneElement, isValidElement, useEffect, useRef, useState } from 'react';
import { Puck } from '@puckeditor/core';
import { ArrowUpRight, Menu } from 'lucide-react';
import '@puckeditor/core/no-external.css';
import { PUBLIC_PAGE_GROUPS } from '../../../backend/shared/publicPages.js';
import { puckConfig } from './puckConfig';
import { fetchPuckPage, publishPuckPage } from './puckPageApi';

const EMPTY_PAGE = { root: { props: {} }, content: [] };
const editorOverrides = {
  headerActions: ({ children }) => isValidElement(children)
    ? cloneElement(children, { type: 'button' })
    : children,
};

function PageEditor({ path, onSelectPage, onOpenNavigation, navigationOpen }) {
  const [page, setPage] = useState({});
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState({});
  const publishing = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchPuckPage(path, controller.signal).then((data) => {
      if (!controller.signal.aborted) setPage({ data: data ?? EMPTY_PAGE });
    }).catch((error) => {
      if (!controller.signal.aborted) setPage({ error: error.message });
    });
    return () => controller.abort();
  }, [attempt, path]);

  async function handlePublish(data) {
    if (publishing.current) return;
    publishing.current = true;
    setStatus({ pending: true, message: 'Publishing sections…' });
    try {
      await publishPuckPage(path, data);
      setStatus({ message: 'Page sections published.' });
    } catch (error) {
      setStatus({ error: true, message: error.message });
    } finally {
      publishing.current = false;
    }
  }

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-2 py-1.5 dark:border-zinc-700 dark:bg-zinc-900 sm:px-3">
        <button
          type="button"
          onClick={onOpenNavigation}
          aria-label="Open admin sidebar"
          aria-expanded={navigationOpen}
          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 lg:hidden"
        >
          <Menu aria-hidden="true" className="size-4" />
        </button>
        <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold sm:max-w-sm">
          <span className="sr-only shrink-0 sm:not-sr-only">Public page</span>
          <select
            value={path}
            onChange={(event) => onSelectPage(event.target.value)}
            disabled={status.pending}
            className="h-9 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 text-sm disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900"
          >
            {PUBLIC_PAGE_GROUPS.map(({ label, pages }) => (
              <optgroup key={label} label={label}>
                {pages.flatMap(([title, url, coreUrl]) => [
                  <option key={url} value={url}>{title}</option>,
                  coreUrl && <option key={coreUrl} value={coreUrl}>PTE Core {title}</option>,
                ])}
              </optgroup>
            ))}
          </select>
        </label>
        <a href={path} target="_blank" rel="noopener noreferrer" title="Open public page" className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800">
          <ArrowUpRight aria-hidden="true" className="size-4" />
          <span className="sr-only sm:not-sr-only">Open public page</span>
        </a>
        {status.message && (
          <p role={status.error ? 'alert' : 'status'} className={`basis-full text-sm sm:basis-auto ${status.error ? 'text-red-600 dark:text-red-400' : ''}`}>
            {status.message}
          </p>
        )}
      </div>

      {page.error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 p-3 text-sm">
          {page.error}
          <button type="button" className="cursor-pointer font-semibold underline" onClick={() => {
            setPage({});
            setAttempt((previous) => previous + 1);
          }}>Retry</button>
        </div>
      )}
      {!page.error && !page.data && <p role="status" className="p-3 text-sm">Loading page sections…</p>}
      {page.data && (
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden bg-white text-slate-900">
          <Puck
            config={puckConfig}
            data={page.data}
            onPublish={handlePublish}
            overrides={editorOverrides}
            height="100%"
          />
        </div>
      )}
    </>
  );
}

export default function PuckEditorPanel({ onOpenNavigation, navigationOpen }) {
  const [path, setPath] = useState('/');

  return (
    <section aria-labelledby="puck-editor-heading" className="flex min-h-0 min-w-0 flex-1 flex-col">
      <h1 id="puck-editor-heading" className="sr-only">Puck Editor</h1>
      <PageEditor key={path} path={path} onSelectPage={setPath} onOpenNavigation={onOpenNavigation} navigationOpen={navigationOpen} />
    </section>
  );
}
