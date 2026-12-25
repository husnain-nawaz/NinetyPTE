import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, Search } from 'lucide-react';
import { JOB_LISTING_STATUS_LABELS, JOB_RECRUITMENT_STAGES } from '../../../backend/shared/jobListings.js';
import FilterDropdown from '../../../frontend/src/components/common/FilterDropdown';
import { TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { apiRequest } from '../../services/adminApiRequest';
import AdminDateRangeField from '../AdminDateRangeField';
import { formatCalendarDate } from '../adminCalendarDates';
import { TablePagination, TableViewport } from '../PaginatedTable';
import RecycleBinToggle from '../recycle-bin/RecycleBinToggle';
import JobApplicantPreview from './JobApplicantPreview';

const field = 'h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:bg-zinc-900';
const button = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:hover:bg-zinc-800';
const surface = 'rounded-2xl border border-slate-200 bg-white dark:border-zinc-700 dark:bg-[#14171c]';
const startFilters = { stage: '', search: '', from: '', through: '', pageSize: 20 };
const jobOptions = [['', 'All jobs']];
const stageOptions = [['', 'All statuses'], ...Object.entries(JOB_RECRUITMENT_STAGES)];
const statuses = {
  active: 'text-emerald-700 dark:text-emerald-300', inactive: 'text-amber-700 dark:text-amber-300',
  trashed: 'text-slate-600 dark:text-zinc-300', deleted: 'text-rose-700 dark:text-rose-300',
};
const jobLabel = (title, company) => [title, company].filter(Boolean).join(' · ');

export default function JobApplicantsPage({ jobId, knownJob, onJobChange, recycled, linkedApplication, onToggleRecycle, onCloseLinkedApplication, onClose }) {
  const heading = useRef(null);
  const titleId = useId();
  const searchId = useId();
  const [filters, setFilters] = useState(startFilters);
  const [navigation, setNavigation] = useState(null);
  const [jobOption, setJobOption] = useState(null);
  const [draftSearch, setDraftSearch] = useState('');
  const [result, setResult] = useState(null);
  const [reload, setReload] = useState(0);
  const [preview, setPreview] = useState(null);
  const applicant = linkedApplication || preview;
  const scope = new URLSearchParams({ ...filters, job: jobId, recycled: recycled ? '1' : '0' }).toString();
  const page = navigation?.scope === scope ? navigation.page : 1;
  const url = `/api/cms/jobs/applicants?${scope}&page=${page}`;
  const previousPage = result?.url === url ? result : null;
  const current = previousPage?.reload === reload ? previousPage : null;
  const data = previousPage?.data;
  const paginationData = result?.scope === scope ? result.data : undefined;
  const loading = !current;
  const fetchedJob = result?.data?.job;
  const job = fetchedJob?.id === jobId ? fetchedJob : knownJob;
  const jobValueLabel = (job && jobLabel(job.title, job.company)) || (jobOption?.id === jobId && jobOption.label) || (jobId ? 'Selected job' : undefined);
  const columns = ['Applicant', 'Job', 'Job status', 'Recruitment status', recycled ? 'Moved to bin (UTC)' : 'Applied (UTC)', 'Preview'];

  useLayoutEffect(() => {
    heading.current.focus({ preventScroll: true });
    heading.current.scrollIntoView({ block: 'nearest' });
  }, []);

  useEffect(() => {
    const request = new AbortController();
    apiRequest(url, { signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setResult(Array.isArray(data?.items) ? { scope, url, reload, data } : { url, reload, error: 'Could not load applicants.' });
    }, (error) => {
      if (!request.signal.aborted) setResult({ url, reload, error: error.message || 'Could not load applicants.' });
    });
    return () => request.abort();
  }, [scope, url, reload]);

  const searchJobs = useCallback(async ({ search, page, signal }) => {
    const params = new URLSearchParams({ search, page, recycled: recycled ? '1' : '0' });
    const result = await apiRequest(`/api/cms/jobs/applicants/job-options?${params}`, { signal });
    return { options: result.items.map(({ id, title, company }) => [id, jobLabel(title, company)]), hasMore: result.hasMore };
  }, [recycled]);

  function changeFilters(changes) {
    setNavigation(null);
    setFilters((previous) => ({ ...previous, ...changes }));
  }

  return (
    <section aria-labelledby={titleId} className="@container min-w-0 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 id={titleId} ref={heading} tabIndex={-1} className="scroll-mt-24 text-2xl font-extrabold outline-none sm:text-3xl">Applied Users</h1>
          {recycled && <span className="rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">Recycle Bin</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={onClose}><ArrowLeft aria-hidden="true" className="size-4" /> Back to Jobs</button>
          <RecycleBinToggle active={recycled} backLabel="Back to Applied Users" className={button} onClick={onToggleRecycle} />
        </div>
      </header>
      <form aria-label="Filter applications" onSubmit={(event) => { event.preventDefault(); changeFilters({ search: draftSearch.trim() }); }}
        className={`${surface} grid grid-cols-2 items-end gap-3 p-4 @4xl:grid-cols-[minmax(12rem,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.25fr)_auto]`}>
        <div className="col-span-2 min-w-0 @4xl:col-span-1">
          <label htmlFor={searchId} className="mb-1 block text-xs font-semibold">Search applicants</label>
          <div className="flex gap-2">
            <input id={searchId} type="search" className={field} value={draftSearch} maxLength={120} placeholder="Name or email"
              onChange={(event) => { setDraftSearch(event.target.value); if (!event.target.value) changeFilters({ search: '' }); }} />
            <button type="submit" aria-label="Search applicants" className={`${button} w-11 shrink-0 px-0`}><Search aria-hidden="true" className="size-4" /></button>
          </div>
        </div>
        <FilterDropdown label="Job" title="Filter applicants by job" options={jobOptions} value={jobId} valueLabel={jobValueLabel}
          fieldClassName={field} searchLabel="Search jobs" loadOptions={searchJobs} emptyMessage="No matching jobs with applications."
          onChange={(id, label) => { setJobOption({ id, label }); onJobChange(id); }} />
        <FilterDropdown label="Recruitment status" title="Filter applicants by recruitment status" options={stageOptions} value={filters.stage}
          fieldClassName={field} onChange={(stage) => changeFilters({ stage })} />
        <AdminDateRangeField label="Applied date (UTC)" title="Filter by application date" emptyLabel="All dates"
          dateFrom={filters.from} dateThrough={filters.through} triggerClassName={`${field} [&>span]:truncate`}
          onRangeChange={(from, through) => changeFilters({ from, through })} />
        <button type="button" className={button} onClick={() => {
          setDraftSearch('');
          setJobOption(null);
          if (jobId) onJobChange('');
          changeFilters({ ...startFilters, pageSize: filters.pageSize });
        }}>Clear filters</button>
      </form>
      <div className={`${surface} overflow-hidden`}>
        <TableViewport label="Applicants table" loading={loading && !data} className="overflow-y-scroll">
          <table className="w-full min-w-192 table-fixed border-collapse text-left text-sm">
            <colgroup>
              <col /><col /><col className="w-28" /><col className="w-36" /><col className="w-36" /><col className="w-24" />
            </colgroup>
            <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-600 dark:bg-zinc-900 dark:text-zinc-400">
              <tr>{columns.map((column) => <th scope="col" key={column} className={`px-3 py-3 sm:px-4 ${column === 'Preview' ? 'sticky right-0 bg-slate-50 dark:bg-zinc-900' : ''}`}>{column}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {loading && !data ? <TableRowsSkeleton cellClass="h-20 px-3 sm:px-4" cells={['h-4 w-20', 'h-4 w-20', 'h-4 w-16', 'h-5 w-20', 'h-4 w-20', 'size-8']} /> : current?.error ? (
                <tr><td colSpan={columns.length} className="space-y-2 px-4 py-4">
                  <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{current.error}</p>
                  <button type="button" className={button} onClick={() => setReload((count) => count + 1)}>Retry</button>
                </td></tr>
              ) : data.items.length === 0 ? <tr><td colSpan={columns.length} className="px-4 py-4 text-slate-600 dark:text-zinc-400">
                {recycled ? 'No applications in the Recycle Bin match these filters.' : 'No applicants match these filters.'}
              </td></tr> : data.items.map((applicant) => (
                <tr key={applicant.recycleId || `${applicant.jobId}:${applicant.userId}`} className="h-20">
                  <th scope="row" className="px-3 py-2 text-left font-semibold sm:px-4">
                    <span title={applicant.name} className="block truncate">{applicant.name}</span>
                    <span title={applicant.email} className="block truncate text-xs font-normal text-slate-600 dark:text-zinc-400">{applicant.email}</span>
                  </th>
                  <td className="px-3 py-2 sm:px-4">
                    <span title={applicant.jobTitle} className="block truncate">{applicant.jobTitle}</span>
                    {applicant.jobCompany && <span title={applicant.jobCompany} className="block truncate text-xs text-slate-600 dark:text-zinc-400">{applicant.jobCompany}</span>}
                  </td>
                  <td className={`px-3 py-2 text-xs font-semibold whitespace-nowrap sm:px-4 ${statuses[applicant.jobStatus] || ''}`}>{JOB_LISTING_STATUS_LABELS[applicant.jobStatus]}</td>
                  <td className="px-3 py-2 sm:px-4"><span className="inline-block rounded-lg bg-theme-accent-soft px-2.5 py-1 text-xs font-semibold text-theme-primary dark:bg-theme-primary/15 dark:text-theme-dark-accent">{JOB_RECRUITMENT_STAGES[applicant.stage]}</span></td>
                  <td className="px-3 py-2 whitespace-nowrap text-slate-600 sm:px-4 dark:text-zinc-400">{formatCalendarDate((recycled ? applicant.trashedAt : applicant.createdAt)?.slice(0, 10))}</td>
                  <td className="sticky right-0 bg-white px-3 py-2 sm:px-4 dark:bg-[#14171c]">
                    <button type="button" aria-haspopup="dialog" aria-label={`Preview application from ${applicant.name}`} title="Preview application"
                      className={`${button} w-11 px-0`} onClick={() => setPreview(applicant)}><Eye aria-hidden="true" className="size-4" /></button>
                    {applicant.resume?.status === 'missing' && <span className="mt-1 block text-xs font-medium whitespace-nowrap text-amber-800 dark:text-amber-300">CV missing</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableViewport>
        <TablePagination label="Applicant pages" itemName="application" page={data?.page ?? page} pageSize={filters.pageSize}
          data={paginationData} loading={loading} error={current?.error}
          onPageChange={(number) => setNavigation({ scope, page: number })} onPageSizeChange={(pageSize) => changeFilters({ pageSize })} />
      </div>
      {applicant && <JobApplicantPreview key={applicant.recycleId || `${applicant.jobId}:${applicant.userId}:${applicant.submissionId || ''}`}
        applicant={applicant} onClose={linkedApplication ? onCloseLinkedApplication : () => setPreview(null)}
        onUpdated={() => setReload((count) => count + 1)} />}
    </section>
  );
}
