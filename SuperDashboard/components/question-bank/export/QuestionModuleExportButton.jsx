import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Download, FileArchive, Link2, LoaderCircle } from 'lucide-react';
import { QUESTION_TRACK_LABELS } from '../../../../backend/shared/practiceTasksMeta.js';
import { QUESTION_EXPORT_MODES } from '../../../../backend/shared/questionExport.js';
import { notify } from '../../../../frontend/src/notifications';
import { downloadQuestionModuleArchive } from './downloadQuestionModuleArchive';

function QuestionModuleExportDialog({ track, skill, taskSlug, taskTitle, onClose }) {
  const [linked, setLinked] = useState(QUESTION_EXPORT_MODES.references);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const dialogRef = useRef(null);
  const request = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  const otherTrack = QUESTION_TRACK_LABELS[track === 'core' ? 'academic' : 'core'];

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => {
      request.current?.abort();
      dialog.close();
    };
  }, []);

  async function download(event) {
    event.preventDefault();
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    setError('');
    try {
      await downloadQuestionModuleArchive({ track, skill, taskSlug, linked, signal: controller.signal });
      if (controller.signal.aborted) return;
      notify.success('Question ZIP download started.');
      onClose();
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message || 'Could not download the question ZIP.');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setChecking(false);
    }
  }

  const options = [
    {
      value: QUESTION_EXPORT_MODES.references,
      label: 'Use references for linked questions',
      description: `Include full data and media for unique questions. Shared questions point to the ${otherTrack} full ZIP.`,
      Icon: Link2,
    },
    {
      value: QUESTION_EXPORT_MODES.full,
      label: 'Include all question data and media',
      description: 'Include the full data and available media for both linked and unlinked questions.',
      Icon: FileArchive,
    },
  ];

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
      <form onSubmit={download}>
        <div className="space-y-4 p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-cyan-500/10 text-cyan-700 dark:text-cyan-300">
              <Download aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 id={titleId} className="text-base font-bold">Export questions</h2>
              <p id={descriptionId} className="text-sm text-slate-600 dark:text-zinc-400">
                {QUESTION_TRACK_LABELS[track]} &middot; {taskTitle}
              </p>
            </div>
          </div>
          <fieldset aria-label="ZIP contents" disabled={checking} className="grid gap-2 disabled:opacity-65">
            {options.map(({ value, label, description, Icon }) => (
              <label key={value} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 hover:border-cyan-500 has-checked:border-cyan-600 has-checked:bg-cyan-500/5 has-focus-visible:outline-2 has-focus-visible:outline-cyan-600 dark:border-zinc-700 dark:has-checked:border-cyan-500">
                <input type="radio" name="linked" value={value} checked={linked === value}
                  onChange={() => { setLinked(value); setError(''); }}
                  className="mt-0.5 size-4 shrink-0 accent-cyan-700" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-slate-600 dark:text-zinc-400">{description}</span>
                </span>
                <Icon aria-hidden="true" className="size-4 shrink-0 text-slate-500 dark:text-zinc-400" />
              </label>
            ))}
          </fieldset>
          {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4 dark:border-zinc-700">
          <button type="button" onClick={onClose}
            className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800">Cancel</button>
          <button type="submit" disabled={checking} aria-busy={checking}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-cyan-700 px-3 py-2 text-sm font-semibold text-white hover:bg-cyan-800 disabled:cursor-wait disabled:opacity-65">
            {checking
              ? <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
              : <Download aria-hidden="true" className="size-4" />}
            {checking ? 'Preparing ZIP…' : 'Download ZIP'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default function QuestionModuleExportButton({ track, skill, taskSlug, taskTitle }) {
  const [open, setOpen] = useState(false);
  const label = `Download ZIP for ${taskTitle} in ${QUESTION_TRACK_LABELS[track]}`;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={label} title={label}
        className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-cyan-500 hover:text-cyan-800 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:text-cyan-300">
        <Download aria-hidden="true" className="size-4" />
        Download ZIP
      </button>
      {open && <QuestionModuleExportDialog {...{ track, skill, taskSlug, taskTitle }} onClose={() => setOpen(false)} />}
    </>
  );
}
