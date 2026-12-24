import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Eye, Search, X } from 'lucide-react';
import { JOB_RECRUITMENT_STAGES } from '../../../backend/shared/jobListings.js';
import { TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { apiRequest } from '../../services/adminApiRequest';
import AdminDateRangeField from '../AdminDateRangeField';
import { formatCalendarDate } from '../adminCalendarDates';
import { TablePagination, TableViewport } from '../PaginatedTable';
import JobApplicantPreview from './JobApplicantPreview';

const field = 'h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:bg-zinc-900';
const button = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:hover:bg-zinc-800';
const columns = ['Applicant', 'Job', 'Status', 'Applied (UTC)', 'Preview'];
const startFilters = { job: '', stage: '', search: '', from: '', through: '', page: 1, pageSize: 20 };

export default function JobApplicantsDialog({ jobs, initialJob, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const jobId = useId();
  const statusId = useId();
  const searchId = useId();
  const [filters, setFilters] = useState({ ...startFilters, job: initialJob?.id || '' });
  const [draftSearch, setDraftSearch] = useState('');
  const [result, setResult] = useState(null);
  const [reload, setReload] = useState(0);
  const [preview, setPreview] = useState(null);
  const url = `/api/cms/jobs/applicants?${new URLSearchParams(filters)}`;
  const current = result?.url === url && result?.reload === reload ? result : null;
  const data = current?.data;
  const loading = !current;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    const request = new AbortController();
    apiRequest(url, { signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setResult(Array.isArray(data?.items) ? { url, reload, data } : { url, reload, error: 'Could not load applicants.' });
    }, (error) => {
      if (!request.signal.aborted) setResult({ url, reload, error: error.message || 'Could not load applicants.' });
    });
    return () => request.abort();
  }, [url, reload]);

  function changeFilters(changes) {
    setFilters((previous) => ({ ...previous, page: 1, ...changes }));
  }

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-5xl overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-[#14171c] dark:text-zinc-100">
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-zinc-700">
        <h2 id={titleId} className="text-lg font-extrabold">Applied Users</h2>
        <button type="button" onClick={onClose} aria-label="Close applied users" className={`${button} w-11 shrink-0 px-0`}><X aria-hidden="true" className="size-5" /></button>
      </header>
      <form onSubmit={(event) => { event.preventDefault(); changeFilters({ search: draftSearch.trim() }); }} className="grid grid-cols-2 items-end gap-3 border-b border-slate-200 p-4 md:grid-cols-[minmax(12rem,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.25fr)_auto] dark:border-zinc-700">
        <div className="col-span-2 min-w-0 md:col-span-1">
          <label htmlFor={searchId} className="mb-1 block text-xs font-semibold">Search applicants</label>
          <div className="flex gap-2">
            <input id={searchId} type="search" className={field} value={draftSearch} maxLength={120} placeholder="Name or email"
              onChange={(event) => { setDraftSearch(event.target.value); if (!event.target.value) changeFilters({ search: '' }); }} />
            <button type="submit" aria-label="Search applicants" className={`${button} w-11 shrink-0 px-0`}><Search aria-hidden="true" className="size-4" /></button>
          </div>
        </div>
        <div className="min-w-0">
          <label htmlFor={jobId} className="mb-1 block text-xs font-semibold">Job</label>
          <select id={jobId} className={field} value={filters.job} onChange={(event) => changeFilters({ job: event.target.value })}>
            <option value="">All jobs</option>
            {jobs.map((job) => <option key={job.id} value={job.id}>{job.title} · {job.company}</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor={statusId} className="mb-1 block text-xs font-semibold">Status</label>
          <select id={statusId} className={field} value={filters.stage} onChange={(event) => changeFilters({ stage: event.target.value })}>
            <option value="">All statuses</option>
            {Object.entries(JOB_RECRUITMENT_STAGES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <AdminDateRangeField label="Applied date (UTC)" title="Filter by application date" emptyLabel="All dates" allowOpenEnds
          dateFrom={filters.from} dateThrough={filters.through} triggerClassName={`${field} [&>span]:truncate`}
          onRangeChange={(from, through) => changeFilters({ from, through })} />
        <button type="button" className={button} onClick={() => { setDraftSearch(''); changeFilters({ ...startFilters, pageSize: filters.pageSize }); }}>Clear filters</button>
      </form>
      <TableViewport label="Applicants table" loading={loading}>
        <table className="w-full min-w-[33rem] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-600 dark:bg-zinc-900 dark:text-zinc-400">
            <tr>{columns.map((column) => <th scope="col" key={column} className={`px-3 py-3 sm:px-4 ${column === 'Preview' ? 'sticky right-0 bg-slate-50 dark:bg-zinc-900' : ''}`}>{column}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
            {loading ? <TableRowsSkeleton cells={['h-4 w-28', 'h-4 w-24', 'h-5 w-20', 'h-4 w-20', 'size-8']} /> : current.error ? (
              <tr><td colSpan={columns.length} className="space-y-2 px-4 py-4">
                <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{current.error}</p>
                <button type="button" className={button} onClick={() => setReload((count) => count + 1)}>Retry</button>
              </td></tr>
            ) : data.items.length === 0 ? <tr><td colSpan={columns.length} className="px-4 py-4 text-slate-600 dark:text-zinc-400">No applicants match these filters.</td></tr>
              : data.items.map((applicant) => (
                <tr key={`${applicant.jobId}:${applicant.userId}`}>
                  <th scope="row" className="max-w-60 px-3 py-2 text-left font-semibold wrap-anywhere sm:px-4">
                    {applicant.name}<span className="block text-xs font-normal text-slate-600 dark:text-zinc-400">{applicant.email}</span>
                  </th>
                  <td className="max-w-60 px-3 py-2 wrap-anywhere sm:px-4">{applicant.jobTitle}</td>
                  <td className="px-3 py-2 sm:px-4"><span className="inline-block rounded-lg bg-theme-accent-soft px-2.5 py-1 text-xs font-semibold text-theme-primary dark:bg-theme-primary/15 dark:text-theme-dark-accent">{JOB_RECRUITMENT_STAGES[applicant.stage]}</span></td>
                  <td className="px-3 py-2 whitespace-nowrap text-slate-600 sm:px-4 dark:text-zinc-400">{formatCalendarDate(applicant.createdAt?.slice(0, 10))}</td>
                  <td className="sticky right-0 bg-white px-3 py-2 sm:px-4 dark:bg-[#14171c]">
                    <button type="button" aria-haspopup="dialog" aria-label={`Preview application from ${applicant.name}`} title="Preview application"
                      className={`${button} w-11 px-0`} onClick={() => setPreview(applicant)}>
                      <Eye aria-hidden="true" className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </TableViewport>
      <TablePagination label="Applicant pages" itemName="application" page={data?.page ?? filters.page} pageSize={filters.pageSize}
        data={data} loading={loading} error={current?.error} onPageChange={(page) => changeFilters({ page })} onPageSizeChange={(pageSize) => changeFilters({ pageSize })} />
      {preview && <JobApplicantPreview applicant={preview} onClose={() => setPreview(null)} onUpdated={() => setReload((count) => count + 1)} />}
    </dialog>
  );
}
