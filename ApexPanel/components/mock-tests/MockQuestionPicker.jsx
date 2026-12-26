import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Check, Eye, ListFilter, Plus } from 'lucide-react';
import { MOCK_SKILLS } from '../../../backend/shared/mockTestPlans.js';
import { getQuestionReference } from '../../../backend/shared/questionReference.js';
import { TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { apiRequest } from '../../services/adminApiRequest';
import DifficultyBadge from '../DifficultyBadge';
import PredictionBadge from '../PredictionBadge';
import MockDialog from './MockDialog';
import MockQuestionPreview, { mockBankPreviewUrl } from './MockQuestionPreview';
import { actionButton, field, iconButton, SelectFilter } from './mockTestControls';

export default function MockQuestionPicker({ form, mode, plan, selected, replacing, onPick, onClose }) {
  const resultsArea = useRef(null);
  const [task, setTask] = useState(replacing ? `${replacing.skill}/${replacing.taskSlug}` :
    `${plan.sections[0].skill}/${plan.sections[0].tasks[0].taskSlug}`);
  const [search, setSearch] = useState('');
  const [predictionOnly, setPredictionOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const [preview, setPreview] = useState(null);
  const options = Object.fromEntries(plan.sections.flatMap(({ skill, tasks }) => tasks.map(({ taskSlug, title }) =>
    [`${skill}/${taskSlug}`, `${MOCK_SKILLS[skill]} · ${title}`])));
  const query = search.trim();
  const queryKey = JSON.stringify([task, query, predictionOnly, page, retry]);
  const pending = result?.key !== queryKey;
  const rows = result?.task === task && result.predictionOnly === predictionOnly ? result.rows : [];

  useLayoutEffect(() => {
    resultsArea.current.scrollTop = 0;
  }, [task, result?.key]);

  useEffect(() => {
    const request = new AbortController();
    const [skill, taskSlug] = task.split('/');
    const params = new URLSearchParams({ track: form.track, mode, skillSection: form.skillSection, skill, taskSlug, page, q: query });
    if (predictionOnly) params.set('predictionOnly', '1');
    const timeout = setTimeout(() => {
      apiRequest(`/api/mock-tests/drafts/questions?${params}`, { signal: request.signal }).then((data) => {
        if (!request.signal.aborted) setResult({ ...data, key: queryKey, task, predictionOnly });
      }, (error) => {
        if (!request.signal.aborted) setResult({ key: queryKey, task, predictionOnly, error: error.message, rows: [] });
      });
    }, 210);
    return () => { clearTimeout(timeout); request.abort(); };
  }, [form.track, form.skillSection, mode, task, query, predictionOnly, page, queryKey]);

  const PickIcon = replacing ? ArrowLeftRight : Plus;
  const visiblePage = result?.page ?? page;
  const canGoBack = !pending && visiblePage > 1;
  const canGoForward = !pending && visiblePage < (result?.totalPages ?? 1);
  const pageButton = `${actionButton} aria-disabled:cursor-default aria-disabled:opacity-50`;
  const pagination = <div className="flex items-center justify-between gap-2 text-xs">
    <button type="button" className={pageButton} aria-disabled={!canGoBack} onClick={() => { if (canGoBack) setPage(visiblePage - 1); }}>Previous</button>
    <span role="status" className="text-center tabular-nums">{pending ? 'Loading questions…' : result.error ? 'Results unavailable' : `Page ${visiblePage} of ${result.totalPages ?? 1}`}</span>
    <button type="button" className={pageButton} aria-disabled={!canGoForward} onClick={() => { if (canGoForward) setPage(visiblePage + 1); }}>Next</button>
  </div>;

  return <MockDialog layout="picker" title={replacing ? 'Replace question' : 'Add questions'} closeLabel="Close question picker"
    onClose={onClose} busy={Boolean(preview)} footer={pagination} toolbar={<div className="grid shrink-0 gap-2 px-4 py-3 sm:grid-cols-2 sm:px-5">
      <SelectFilter label="Question type" options={options} value={task} onChange={(value) => { setTask(value); setPage(1); }} />
      <div className="flex min-w-0 items-end gap-2">
        <label className="min-w-0 flex-1 space-y-1 text-xs font-semibold">
          <span className="block">Search Question Bank</span>
          <input type="search" className={`${field} px-3`} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        </label>
        <button type="button" aria-label="Prediction questions only" aria-pressed={predictionOnly} title="Filter prediction questions"
          onClick={() => { setPredictionOnly((current) => !current); setPage(1); }}
          className={`${actionButton} min-w-11 shrink-0 px-2.5 text-xs aria-pressed:border-cyan-600 aria-pressed:bg-cyan-50 aria-pressed:text-cyan-800 dark:aria-pressed:border-cyan-500 dark:aria-pressed:bg-cyan-950 dark:aria-pressed:text-cyan-200`}>
          <ListFilter aria-hidden="true" className="size-4" />
          <span className="hidden sm:inline">Prediction</span>
        </button>
      </div>
    </div>}>
    <div ref={resultsArea} className="apex-mock-dialog-scroll border-t border-slate-200 dark:border-zinc-700">
      <table aria-label="Eligible Question Bank entries" aria-busy={pending} className="w-full table-fixed border-separate border-spacing-0 text-left text-sm">
        <colgroup><col /><col className="w-[4.5rem] sm:w-24" /><col className="hidden w-24 sm:table-column" /><col className="w-25 sm:w-28" /></colgroup>
        <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-zinc-800"><tr>
          <th scope="col" className="py-2 ps-4 sm:ps-5">Question</th>
          <th scope="col" className="px-1 py-2">Difficulty</th>
          <th scope="col" className="hidden px-1 py-2 sm:table-cell">Prediction</th>
          <th scope="col"><span className="sr-only">Question actions</span></th>
        </tr></thead>
        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
          {pending && !rows.length && <TableRowsSkeleton count={6} cellClassName="h-14 px-2"
            cells={['ms-2 w-4/5', 'w-12', 'w-14', 'w-8']} columnClassNames={['', '', 'hidden sm:table-cell']} />}
          {rows.map((question) => {
            const code = getQuestionReference(question);
            const inMock = selected.has(question.id);
            const Icon = inMock ? Check : PickIcon;
            const label = `${inMock ? 'Already selected' : replacing ? 'Replace with' : 'Add'} ${code}`;
            const prediction = question.isPrediction ? <PredictionBadge /> : null;
            return <tr key={question.id}>
              <th scope="row" className="wrap-anywhere py-1.5 ps-4 pe-2 font-semibold sm:ps-5">{question.title}
                <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-normal text-slate-500 dark:text-zinc-400">
                  {code}{prediction && <span className="sm:hidden">{prediction}</span>}
                </span>
              </th>
              <td className="px-1 py-1.5"><DifficultyBadge difficulty={question.difficulty} fallback="Unrated" /></td>
              <td className="hidden px-1 py-1.5 sm:table-cell">{prediction}</td>
              <td className="py-1.5 ps-1"><div className="flex gap-1">
                <button type="button" className={iconButton} aria-label={`Preview ${code}`} title="Preview question" onClick={() => setPreview(question)}>
                  <Eye aria-hidden="true" className="size-4" />
                </button>
                <button type="button" className={`${iconButton} aria-disabled:cursor-default aria-disabled:opacity-60`} aria-label={label}
                  title={label} aria-disabled={inMock} onClick={() => { if (!inMock) onPick(question); }}>
                  <Icon aria-hidden="true" className="size-4" />
                </button>
              </div></td>
            </tr>;
          })}
          {!pending && result.error && <tr><td colSpan={4} className="p-4 text-center">
            <p role="alert" className="mb-2 text-rose-700 dark:text-rose-300">{result.error}</p>
            <button type="button" className={actionButton} onClick={() => setRetry((value) => value + 1)}>Retry</button>
          </td></tr>}
          {!pending && !rows.length && !result.error && <tr><td colSpan={4} className="p-5 text-center">
            {predictionOnly ? 'No eligible prediction questions on this page.' : 'No eligible questions on this page.'}
          </td></tr>}
        </tbody>
      </table>
    </div>
    {preview && <MockQuestionPreview question={preview} url={mockBankPreviewUrl(form, mode, preview.id)} track={form.track} onClose={() => setPreview(null)} />}
  </MockDialog>;
}
