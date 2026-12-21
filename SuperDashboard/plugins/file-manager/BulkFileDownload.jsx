import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Archive, LoaderCircle } from 'lucide-react';
import { MAX_BULK_DOWNLOAD_FILES, MIN_BULK_DOWNLOAD_FILES } from '../../../backend/shared/mediaDownload.js';
import { downloadMediaArchive } from './fileManagerMedia';

const ACTION = 'cursor-pointer rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:border-teal-500 disabled:cursor-default disabled:opacity-50 dark:border-zinc-700';
const FILE_ITEM = '.wx-cards .wx-item[data-id], .wx-list .wx-row[data-id]';

function BulkFileCheckboxes({ filesRef, files, selected, pending, onToggle }) {
  const [targets, setTargets] = useState([]);
  const fileByItem = useMemo(() => new Map(files.map((file) => [`:${file.id}`, file])), [files]);

  useEffect(() => {
    const explorer = filesRef.current;

    // The file manager owns its cards and virtualized rows. Attach controls to the items it renders.
    function readTargets() {
      const next = [...explorer.querySelectorAll(FILE_ITEM)].flatMap((item) => {
        const itemId = item.dataset.id;
        const target = item.matches('.wx-row') ? item.querySelector('.wx-name-cell') : item;
        return target && fileByItem.has(itemId) ? [{ itemId, target }] : [];
      });
      setTargets((previous) => previous.length === next.length && previous.every(({ itemId, target }, index) =>
        itemId === next[index].itemId && target === next[index].target) ? previous : next);
    }

    function selectItem(event) {
      if (!(event.target instanceof Element) || event.defaultPrevented ||
          event.target.closest('input, button, [data-action-id], [role="menuitem"]')) return;
      const item = event.target.closest(FILE_ITEM);
      const file = fileByItem.get(item?.dataset.id);
      if (file) onToggle(file.assetId);
    }

    const observer = new MutationObserver(readTargets);
    observer.observe(explorer, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-id'] });
    explorer.addEventListener('click', selectItem);
    readTargets();
    return () => {
      observer.disconnect();
      explorer.removeEventListener('click', selectItem);
    };
  }, [fileByItem, filesRef, onToggle]);

  const full = selected.size >= MAX_BULK_DOWNLOAD_FILES;
  return targets.map(({ itemId, target }) => {
    const file = fileByItem.get(itemId);
    if (!file) return null;
    const checked = selected.has(file.assetId);
    return createPortal(
      <input type="checkbox" className="media-bulk-checkbox" aria-label={`Select ${file.name}`} checked={checked}
        disabled={pending || (full && !checked)} onChange={() => onToggle(file.assetId)} />,
      target,
      file.assetId,
    );
  });
}

export default function BulkFileDownload({ files, loading, filesRef }) {
  const [selected, setSelected] = useState(() => new Set());
  const [feedback, setFeedback] = useState(null);
  const [pending, setPending] = useState(false);
  const request = useRef(null);
  const full = selected.size >= MAX_BULK_DOWNLOAD_FILES;
  const hasUnselected = files.some(({ assetId }) => !selected.has(assetId));

  useEffect(() => () => request.current?.abort(), []);

  const toggle = useCallback((assetId) => {
    if (request.current) return;
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(assetId)) next.delete(assetId);
      else if (next.size < MAX_BULK_DOWNLOAD_FILES) next.add(assetId);
      return next;
    });
    setFeedback(null);
  }, []);

  function selectPage() {
    setSelected((previous) => {
      const next = new Set(previous);
      for (const { assetId } of files) {
        if (next.size >= MAX_BULK_DOWNLOAD_FILES) break;
        next.add(assetId);
      }
      return next;
    });
    setFeedback(null);
  }

  async function download() {
    if (request.current || selected.size < MIN_BULK_DOWNLOAD_FILES) return;
    const controller = new AbortController();
    request.current = controller;
    setFeedback(null);
    setPending(true);
    try {
      await downloadMediaArchive(selected, controller.signal);
      if (!controller.signal.aborted) setFeedback({ message: 'ZIP download started.' });
    } catch (error) {
      if (!controller.signal.aborted) setFeedback({ error: error.message || 'Could not prepare the ZIP.' });
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return (
    <>
      <div className="shrink-0 space-y-2 border-b border-slate-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p aria-live="polite" className="text-sm font-bold tabular-nums">{selected.size} / {MAX_BULK_DOWNLOAD_FILES} selected</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className={ACTION} onClick={selectPage} disabled={pending || full || loading || !hasUnselected}>Select page</button>
            <button type="button" className={ACTION} disabled={pending || !selected.size}
              onClick={() => { setSelected(new Set()); setFeedback(null); }}>Clear selection</button>
            <button type="button" onClick={download} disabled={pending || selected.size < MIN_BULK_DOWNLOAD_FILES}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:cursor-default disabled:opacity-50">
              {pending ? <LoaderCircle aria-hidden="true" className="size-3.5 motion-safe:animate-spin" /> : <Archive aria-hidden="true" className="size-3.5" />}
              {pending ? 'Checking files…' : 'Download ZIP'}
            </button>
          </div>
        </div>
        {feedback?.error ? <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{feedback.error}</p>
          : <p role="status" className="text-xs text-slate-600 dark:text-zinc-400">{feedback?.message || `Choose ${MIN_BULK_DOWNLOAD_FILES} to ${MAX_BULK_DOWNLOAD_FILES} files across pages.`}</p>}
      </div>
      <BulkFileCheckboxes filesRef={filesRef} files={files} selected={selected} pending={pending} onToggle={toggle} />
    </>
  );
}
