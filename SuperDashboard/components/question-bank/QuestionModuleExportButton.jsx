import { useEffect, useRef, useState } from 'react';
import { Download, LoaderCircle } from 'lucide-react';
import { QUESTION_TRACK_LABELS } from '../../../backend/shared/practiceTasksMeta.js';
import { notify } from '../../../frontend/src/notifications';
import { downloadQuestionModuleArchive } from '../../services/superAdminApi';

export default function QuestionModuleExportButton({ track, skill, taskSlug, taskTitle }) {
  const [checking, setChecking] = useState(false);
  const request = useRef(null);
  const label = `Download all ${taskTitle} questions for ${QUESTION_TRACK_LABELS[track]} as a ZIP`;

  useEffect(() => () => request.current?.abort(), []);

  async function download() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    try {
      await downloadQuestionModuleArchive({ track, skill, taskSlug, signal: controller.signal });
      if (!controller.signal.aborted) notify.success('Question ZIP download started.');
    } catch (error) {
      if (!controller.signal.aborted) notify.error(error.message || 'Could not download the question ZIP.');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setChecking(false);
    }
  }

  return (
    <button type="button" onClick={download} disabled={checking} aria-label={label} title={label}
      className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-cyan-500 hover:text-cyan-800 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-wait disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:text-cyan-300">
      {checking ? <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> : <Download aria-hidden="true" className="size-4" />}
      {checking ? 'Preparing ZIP…' : 'Download ZIP'}
    </button>
  );
}
