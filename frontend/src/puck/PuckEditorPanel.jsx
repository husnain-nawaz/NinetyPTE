import { cloneElement, isValidElement, useEffect, useRef, useState } from 'react';
import { Puck } from '@puckeditor/core';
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

function PageEditor({ path, onSelectPage }) {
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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid w-full max-w-sm gap-1.5 text-sm font-semibold">
          Public page
          <select
            value={path}
            onChange={(event) => onSelectPage(event.target.value)}
            disabled={status.pending}
            className="min-w-0 rounded-lg border border-slate-300 bg-white p-2.5 text-sm disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900"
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
        <a href={path} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold hover:bg-slate-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
          Open public page
        </a>
      </div>

      {status.message && <p role={status.error ? 'alert' : 'status'} className={status.error ? 'text-sm text-red-600 dark:text-red-400' : 'text-sm'}>{status.message}</p>}
      {page.error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          {page.error}
          <button type="button" className="cursor-pointer font-semibold underline" onClick={() => {
            setPage({});
            setAttempt((previous) => previous + 1);
          }}>Retry</button>
        </div>
      )}
      {!page.error && !page.data && <p role="status" className="text-sm">Loading page sections…</p>}
      {page.data && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-zinc-700">
          <Puck
            config={puckConfig}
            data={page.data}
            onPublish={handlePublish}
            overrides={editorOverrides}
            height="max(560px, calc(100dvh - 15rem))"
          />
        </div>
      )}
    </>
  );
}

export default function PuckEditorPanel() {
  const [path, setPath] = useState('/');

  return (
    <section aria-labelledby="puck-editor-heading" className="min-w-0 space-y-4">
      <div>
        <h1 id="puck-editor-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Puck Editor</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">Build sections to publish below the selected page’s existing content.</p>
      </div>
      <PageEditor key={path} path={path} onSelectPage={setPath} />
    </section>
  );
}
