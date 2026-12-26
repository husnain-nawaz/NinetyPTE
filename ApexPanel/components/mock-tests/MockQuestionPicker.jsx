import { useEffect, useId, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { MOCK_DIFFICULTY_LABELS, MOCK_SKILLS } from '../../../backend/shared/mockTestPlans.js';
import { getQuestionReference } from '../../../backend/shared/questionReference.js';
import { TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { apiRequest } from '../../services/adminApiRequest';
import { actionButton, field, iconButton, SelectFilter } from './mockTestControls';

export default function MockQuestionPicker({ form, mode, plan, selected, replacing, onPick, onClose }) {
  const headingId = useId();
  const dialog = useRef(null);
  const [task, setTask] = useState(replacing ? `${replacing.skill}/${replacing.taskSlug}` :
    `${plan.sections[0].skill}/${plan.sections[0].tasks[0].taskSlug}`);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const options = Object.fromEntries(plan.sections.flatMap(({ skill, tasks }) => tasks.map(({ taskSlug, title }) =>
    [`${skill}/${taskSlug}`, `${MOCK_SKILLS[skill]} · ${title}`])));
  const queryKey = JSON.stringify([task, search.trim(), page, retry]);
  const pending = result?.key !== queryKey;
  const rows = pending ? [] : result.rows;

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    const request = new AbortController();
    const [skill, taskSlug] = task.split('/');
    const params = new URLSearchParams({ track: form.track, mode, skillSection: form.skillSection, skill, taskSlug, page, q: search.trim() });
    const timeout = setTimeout(() => {
      apiRequest(`/api/mock-tests/drafts/questions?${params}`, { signal: request.signal }).then((data) => {
        if (!request.signal.aborted) setResult({ ...data, key: queryKey });
      }, (error) => {
        if (!request.signal.aborted) setResult({ key: queryKey, error: error.message, rows: [] });
      });
    }, 210);
    return () => { clearTimeout(timeout); request.abort(); };
  }, [form.track, form.skillSection, mode, task, search, page, queryKey]);

  return <dialog ref={dialog} aria-labelledby={headingId} onCancel={(event) => { event.preventDefault(); onClose(); }}
    className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl backdrop:bg-slate-950/60 sm:p-5 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
    <div className="flex items-center justify-between gap-2">
      <h3 id={headingId} className="text-lg font-bold">{replacing ? 'Replace question' : 'Add questions'}</h3>
      <button type="button" aria-label="Close question picker" className={iconButton} onClick={onClose}><X className="size-4" /></button>
    </div>
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      <SelectFilter label="Question type" options={options} value={task} onChange={(value) => { setTask(value); setPage(1); }} />
      <label className="space-y-1 text-xs font-semibold">
        <span className="block">Search Question Bank</span>
        <input type="search" className={`${field} px-3`} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
      </label>
    </div>
    {result?.error && !pending && <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">{result.error}
      <button type="button" className="ms-2 underline" onClick={() => setRetry((value) => value + 1)}>Retry</button>
    </p>}
    <table aria-label="Eligible Question Bank entries" aria-busy={pending} className="mt-3 w-full text-left text-sm">
      <thead><tr className="bg-slate-50 dark:bg-zinc-800"><th className="p-2">Question</th><th className="p-2">Difficulty</th><th className="p-2"><span className="sr-only">Select</span></th></tr></thead>
      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
        {pending && <TableRowsSkeleton count={5} cells={['w-4/5', 'w-16', 'w-8']} />}
        {rows.map((question) => {
          const code = getQuestionReference(question);
          return <tr key={question.id}>
            <th scope="row" className="break-words px-2 py-1.5 font-semibold">{question.title}<span className="block text-xs font-normal text-slate-500 dark:text-zinc-400">{code}</span></th>
            <td className="px-2 py-1.5">{MOCK_DIFFICULTY_LABELS[question.difficulty] ?? 'Unrated'}</td>
            <td className="px-2 py-1.5 text-right"><button type="button" className={iconButton} aria-label={`${replacing ? 'Replace with' : 'Add'} ${code}`}
              title={selected.has(question.id) ? 'Already selected' : 'Select question'} disabled={selected.has(question.id)}
              onClick={() => onPick(question)}><Plus aria-hidden="true" className="size-4" /></button></td>
          </tr>;
        })}
        {!pending && !rows.length && !result.error && <tr><td colSpan={3} className="p-5 text-center">No eligible questions on this page.</td></tr>}
      </tbody>
    </table>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
      <button type="button" className={actionButton} disabled={pending || page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span role="status">{pending ? 'Loading questions…' : `Page ${result.page ?? page} of ${result.totalPages ?? 1}`}</span>
      <button type="button" className={actionButton} disabled={pending || (result.page ?? page) >= (result.totalPages ?? 1)} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  </dialog>;
}
