import { ApexPanelPageHeading } from '../ApexPanelPagePin';
import { useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Briefcase, CirclePause, ExternalLink, Link2, Mail, MapPin, Pencil, Phone, Play, Plus, RotateCcw, Search, Trash2, UsersRound } from 'lucide-react';
import { getJobCountry, JOB_LISTING_LIFETIME_DAYS } from '../../../backend/shared/jobListings.js';
import { ListRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import FilterDropdown from '../../../frontend/src/components/common/FilterDropdown';
import { countryNames } from '../../../frontend/src/utils/countryRegions';
import { formatJobPosted, getJobLocationOptions, jobApplicationMailto, matchesJobLocation, publicJobPath } from '../../../frontend/src/jobs/pteJobs.js';
import JobSocialLinks from '../../../frontend/src/jobs/JobSocialLinks';
import JobListingCard from '../../../frontend/src/jobs/JobListingCard';
import JobLocationFilter from '../../../frontend/src/jobs/JobLocationFilter';
import usePublishedJobs from '../../../frontend/src/jobs/usePublishedJobs';
import { notify } from '../../../frontend/src/notifications';
import { apiRequest } from '../../services/adminApiRequest';
import AccountConfirmationDialog from '../AccountConfirmationDialog';
import AdminDateRangeField from '../AdminDateRangeField';
import { formatCalendarDate } from '../adminCalendarDates';
import PermanentDeleteButton from '../recycle-bin/PermanentDeleteButton';
import RecycleBinToggle from '../recycle-bin/RecycleBinToggle';
import JobEditorDialog from './JobEditorDialog';
import JobApplicantsPage from './JobApplicantsPage';
import JobHistory from './JobHistory';
import JobNotificationReason from './JobNotificationReason';
import { TablePagination } from '../PaginatedTable';

const postedOptions = [['', 'Any time'], ['1', 'Past 24 hours'], ['3', 'Past 3 days'], ['7', 'Past week']];
const pageSizes = [3, 6];
const surface = 'rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#14171c]';
const muted = 'text-slate-600 dark:text-zinc-400';
const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary';
const field = `h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950 ${focus}`;
const button = `inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold ${focus}`;
const secondary = `${button} border border-slate-200 bg-white hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800`;
const primary = `${button} bg-theme-primary text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover`;
const emptyRange = { from: '', through: '' };
const prompts = {
  deactivate: { title: 'Make job inactive?', label: 'Make inactive', description: 'Hide this job from the public board and close applications.', icon: CirclePause },
  reactivate: { title: 'Make job active?', label: 'Make active', description: 'Show this job on the public board for the rest of its original listing period.', icon: Play },
  trash: { title: 'Move job to the Recycle Bin?', label: 'Move to Recycle Bin', description: 'You can restore this listing from the Recycle Bin.', icon: Trash2, danger: true },
  restore: { title: 'Restore job?', label: 'Restore job', description: 'Return this listing to Inactive Jobs.', icon: RotateCcw },
  purge: { title: 'Delete job permanently?', label: 'Delete permanently', description: 'This permanently removes the listing. Applicant CVs are available in Advanced File Manager.', icon: Trash2, danger: true },
};

function applicantsPath(jobId) {
  const query = new URLSearchParams({ view: 'jobs', applicants: 'active' });
  if (jobId) query.set('job', jobId);
  return `?${query}`;
}

function JobDetails({ job, id, headingRef, applicantsHref, onEdit, onAction, actionBusy }) {
  const jobCountry = getJobCountry(job);
  const status = job.status || 'active';

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(publicJobPath(job.id), window.location.origin).href);
      notify.success('Job link copied.');
    } catch {
      notify.error('Could not copy the job link.');
    }
  }

  return (
    <article id={id} aria-labelledby={`${id}-heading`} tabIndex={0} className={`${surface} min-w-0 self-start shadow-xs @3xl:max-h-[calc(100dvh-10rem)] @3xl:overflow-y-auto`}>
      <header className="space-y-3 rounded-t-2xl border-b border-slate-200 bg-theme-accent-soft/70 p-4 sm:p-5 dark:border-zinc-800 dark:bg-theme-primary/15">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <p className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-theme-primary dark:bg-zinc-900 dark:text-theme-dark-accent">
              <Briefcase aria-hidden="true" className="size-3.5" />{job.type}
            </p>
            <h2 id={`${id}-heading`} ref={headingRef} tabIndex={-1} className="scroll-mt-24 break-words text-xl font-extrabold leading-snug tracking-tight sm:text-2xl">{job.title}</h2>
          </div>
          {status === 'active' && <button type="button" onClick={copyLink} aria-label="Copy job link" title="Copy job link"
            className={`${secondary} size-11 shrink-0 px-0`}>
            <Link2 aria-hidden="true" className="size-4" />
          </button>}
        </div>
        <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm ${muted}`}>
          <span className="font-semibold">{job.company}</span>
          <span className="inline-flex items-center gap-1"><MapPin aria-hidden="true" className="size-4 shrink-0" />{job.location}</span>
          {jobCountry && <span>Applications in {countryNames.of(jobCountry)}</span>}
        </p>
      </header>

      <div className="space-y-5 p-4 sm:p-5">
        {onAction && <div aria-label="Job actions" role="group" className="flex flex-wrap items-center gap-2">
          {status !== 'trashed' && <button type="button" aria-label="Edit job" title="Edit job" aria-haspopup="dialog" onClick={onEdit}
            disabled={actionBusy} className={`${secondary} max-sm:size-11 max-sm:px-0`}>
            <Pencil aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Edit job</span>
          </button>}
          {(status === 'active' ? ['deactivate'] : status === 'inactive' ? (job.expired ? ['trash'] : ['reactivate', 'trash']) : ['restore']).map((action) => {
            const { icon: Icon, label } = prompts[action];
            return <button key={action} type="button" aria-haspopup="dialog" disabled={actionBusy} onClick={() => onAction(action)} className={secondary}>
              <Icon aria-hidden="true" className="size-4" />{label}
            </button>;
          })}
          {status === 'trashed' && <PermanentDeleteButton label={job.title} disabled={actionBusy} onClick={() => onAction('purge')} />}
          <JobHistory jobId={job.id} />
          {status === 'inactive' && job.expired && <p className={`text-xs ${muted}`}>Listing period ended after {JOB_LISTING_LIFETIME_DAYS} days.</p>}
        </div>}
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {[
            ['Compensation', job.salary || 'Not specified'], ['Experience', job.experience || 'Not specified'],
            ['Created', formatCalendarDate(job.createdAt?.slice(0, 10) || '') || formatJobPosted(job.postedDaysAgo)],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 rounded-xl bg-slate-50 p-3 dark:bg-zinc-900">
              <dt className={`text-xs ${muted}`}>{label}</dt>
              <dd className="mt-1 break-words font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-200 pb-4 dark:border-zinc-800">
          <a href={jobApplicationMailto(job, `Application: ${job.title}`)} className={`${primary} max-w-full`}>
            <Mail aria-hidden="true" className="size-4 shrink-0" /><span className="min-w-0 break-all">{job.email}</span>
          </a>
          {job.phone && <a href={`tel:${job.phone}`} className={secondary}>
            <Phone aria-hidden="true" className="size-4 shrink-0" /> {job.phone}
          </a>}
          {applicantsHref && <Link className={secondary} to={applicantsHref}>
            <UsersRound aria-hidden="true" className="size-4" /> Applied Users
          </Link>}
          <JobSocialLinks job={job} />
        </div>
        <div className="space-y-2">
          <h3 className="font-bold">Job description</h3>
          <p className={`text-sm leading-relaxed whitespace-pre-line ${muted}`}>{job.description}</p>
        </div>
        {[
          ['Responsibilities', job.responsibilities], ['Requirements', job.requirements],
        ].filter(([, items]) => items.length).map(([label, items]) => (
          <div key={label} className="space-y-2">
            <h3 className="font-bold">{label}</h3>
            <ul className={`list-disc space-y-1.5 pl-5 text-sm leading-relaxed marker:text-theme-primary dark:marker:text-theme-dark-accent ${muted}`}>
              {items.map((item, index) => <li key={index}>{item}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </article>
  );
}

export default function JobsPanel({ canPublish }) {
  const detailsId = useId();
  const headingRef = useRef(null);
  const [params, setParams] = useSearchParams();
  const applicantsView = params.get('applicants');
  const recycledApplications = applicantsView === 'recycle-bin';
  const showingApplicants = canPublish && (applicantsView === 'active' || recycledApplications);
  const applicantJobId = params.get('job')?.toLowerCase() || '';
  const recycleId = params.get('recycleId');
  const jobId = params.get('jobId');
  const userId = params.get('userId');
  const linkedApplication = recycledApplications
    ? recycleId && { recycleId }
    : jobId && userId && { jobId, userId, submissionId: params.get('submission') };
  const { jobs: listings, loading, loadError, updateJob, refresh } = usePublishedJobs(canPublish, { enabled: !showingApplicants });
  const [editorJob, setEditorJob] = useState();
  const [status, setStatus] = useState('active');
  const [confirmation, setConfirmation] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [draftSearch, setDraftSearch] = useState('');
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState('');
  const [posted, setPosted] = useState('');
  const [dateRange, setDateRange] = useState(emptyRange);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(pageSizes[0]);
  const [selectedId, setSelectedId] = useState(null);

  const postedFrom = posted ? Date.now() - Number(posted) * 86_400_000 : null;
  const matchingJobs = listings.filter((job) => {
    const createdDay = job.createdAt?.slice(0, 10) || '';
    return (job.status || 'active') === status &&
      (postedFrom === null || Date.parse(job.createdAt) >= postedFrom) &&
      (!dateRange.from || createdDay >= dateRange.from) && (!dateRange.through || createdDay <= dateRange.through) &&
      (!search || [job.title, job.company, job.description, job.location].some((text) => text?.toLowerCase().includes(search)));
  });
  const locations = getJobLocationOptions(matchingJobs);
  if (location && !locations.has(location)) {
    setLocation('');
    setPage(1);
  }
  const filtered = location ? matchingJobs.filter((job) => matchesJobLocation(job, location)) : matchingJobs;
  const totalPages = Math.ceil(filtered.length / pageSize);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const jobs = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selected = jobs.find(({ id }) => id === selectedId) ?? jobs[0];

  function selectJob(id, card) {
    setSelectedId(id);
    requestAnimationFrame(() => {
      const heading = headingRef.current;
      if (!heading) return;
      const stacked = heading.getBoundingClientRect().left < card.getBoundingClientRect().right;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: stacked ? 'start' : 'nearest' });
    });
  }

  function resetFilters() {
    setDraftSearch('');
    setSearch('');
    setLocation('');
    setPosted('');
    setDateRange(emptyRange);
    setPage(1);
  }

  async function publishJob(draft) {
    const job = await apiRequest('/api/cms/jobs', { method: 'POST', body: JSON.stringify(draft) });
    updateJob(job);
    refresh();
    resetFilters();
    setStatus('active');
    setSelectedId(job.id);
    setEditorJob(undefined);
    notify.success('Job published on the public job board.');
  }

  async function editJob(draft) {
    const saved = await apiRequest(`/api/cms/jobs/${encodeURIComponent(editorJob.id)}`, {
      method: 'PUT', body: JSON.stringify(draft),
    });
    updateJob(saved);
    refresh();
    setEditorJob(undefined);
    notify.success('Job updated.');
  }

  function changeStatus(next) {
    setStatus(next);
    setSelectedId(null);
    setPage(1);
  }

  async function confirmAction() {
    const { job, action, reason } = confirmation;
    setConfirmation(null);
    setActionBusy(true);
    const path = `/api/cms/jobs/${encodeURIComponent(job.id)}`;
    try {
      if (action === 'purge') {
        await apiRequest(path, { method: 'DELETE', body: JSON.stringify({ revision: job.revision, reason }) });
        updateJob(null, job.id);
        notify.success('Job permanently deleted.');
      } else {
        const saved = await apiRequest(path + '/status', { method: 'PATCH', body: JSON.stringify({ action, revision: job.revision, reason }) });
        updateJob(saved);
        notify.success(saved.status === 'trashed' ? 'Job moved to the Recycle Bin.' : saved.status === 'active' ? 'Job is active.' : 'Job is inactive.');
      }
      setSelectedId(null);
    } catch (error) {
      notify.error(error.message || 'Could not change the job status.');
    } finally {
      refresh();
      setActionBusy(false);
    }
  }

  function changeApplicantsView(view, replace = false) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const key of ['applicants', 'jobId', 'userId', 'recycleId', 'submission']) next.delete(key);
      if (view) next.set('applicants', view);
      else next.delete('job');
      return next;
    }, { replace });
  }

  function changeApplicantJob(job) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (job) next.set('job', job);
      else next.delete('job');
      return next;
    }, { replace: true });
  }

  if (showingApplicants) {
    return <JobApplicantsPage jobId={applicantJobId} knownJob={listings.find(({ id }) => id === applicantJobId)}
      onJobChange={changeApplicantJob} recycled={recycledApplications} linkedApplication={linkedApplication}
      onToggleRecycle={() => changeApplicantsView(recycledApplications ? 'active' : 'recycle-bin')}
      onCloseLinkedApplication={() => changeApplicantsView(applicantsView, true)}
      onClose={() => changeApplicantsView(null)} />;
  }

  return (
    <section className="@container min-w-0 space-y-4" aria-labelledby="jobs-heading">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <ApexPanelPageHeading id="jobs-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Jobs</ApexPanelPageHeading>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={publicJobPath()} target="_blank" rel="noopener noreferrer" aria-label="Public job board" title="Public job board" className={`${secondary} max-sm:size-11 max-sm:px-0`}>
            <ExternalLink aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Public job board</span>
          </Link>
          {canPublish && <Link className={secondary} to={applicantsPath()}>
            <UsersRound aria-hidden="true" className="size-4" /> Applied Users
          </Link>}
          {canPublish && <RecycleBinToggle className={secondary} active={status === 'trashed'} onClick={() => changeStatus(status === 'trashed' ? 'active' : 'trashed')} />}
          {canPublish && <button type="button" aria-haspopup="dialog" className={primary} onClick={() => setEditorJob(null)}>
            <Plus aria-hidden="true" className="size-4" /> Add Job
          </button>}
        </div>
      </header>
      {canPublish && editorJob !== undefined && <JobEditorDialog job={editorJob} onPublish={editorJob ? editJob : publishJob} onClose={() => setEditorJob(undefined)} />}
      {confirmation && <AccountConfirmationDialog title={prompts[confirmation.action].title}
        description={`${confirmation.job.title}. ${prompts[confirmation.action].description}`} confirmLabel={prompts[confirmation.action].label}
        icon={prompts[confirmation.action].icon} danger={prompts[confirmation.action].danger}
        onCancel={() => setConfirmation(null)} onConfirm={confirmAction}>
        <JobNotificationReason value={confirmation.reason} onChange={(reason) => setConfirmation((current) => ({ ...current, reason }))} />
      </AccountConfirmationDialog>}
      {canPublish && status !== 'trashed' && <div role="group" aria-label="Job status" className="flex flex-wrap gap-2">
        {[['active', 'Active'], ['inactive', 'Inactive']].map(([key, label]) => <button type="button" key={key}
          aria-pressed={status === key} onClick={() => changeStatus(key)} className={status === key ? primary : secondary}>{label}</button>)}
      </div>}
      {status === 'trashed' && <h2 className="text-lg font-bold">Recycle Bin</h2>}
      {loadError && <p role="status" className={`text-sm ${muted}`}>Jobs could not be loaded.</p>}

      <form aria-label="Filter jobs" className={`${surface} grid gap-3 p-3.5 @xs:grid-cols-2 @4xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto] @4xl:items-end`}
        onSubmit={(event) => { event.preventDefault(); setSearch(draftSearch.trim().toLowerCase()); setPage(1); }}>
        <label className="block min-w-0 @xs:col-span-2 @3xl:col-span-1">
          <span className="mb-1 block text-xs font-semibold">Search jobs</span>
          <input type="search" className={field} placeholder="Job title, company or keyword" value={draftSearch}
            onChange={(event) => {
              setDraftSearch(event.target.value);
              if (!event.target.value) { setSearch(''); setPage(1); }
            }} />
        </label>
        <JobLocationFilter locations={locations} value={location} fieldClassName={field}
          onChange={(value) => { setLocation(value); setPage(1); }} />
        <FilterDropdown label="Posted" title="Filter jobs by posted date" options={postedOptions} value={posted} fieldClassName={field}
          onChange={(value) => { setPosted(value); setDateRange(emptyRange); setPage(1); }} />
        <AdminDateRangeField label="Created date (UTC)" title="Filter by job creation date" emptyLabel="All dates" triggerClassName={`${field} [&>span]:truncate`}
          dateFrom={dateRange.from} dateThrough={dateRange.through}
          onRangeChange={(from, through) => { setDateRange({ from, through }); setPosted(''); setPage(1); }} />
        <button type="submit" className={`${primary} @xs:col-span-2 @3xl:col-span-1`}><Search aria-hidden="true" className="size-4" /> Search</button>
      </form>

      {selected ? <div className="grid min-w-0 items-start gap-4 @3xl:grid-cols-[minmax(16rem,2fr)_minmax(0,3fr)]">
        <div className="min-w-0 space-y-3">
          <ul aria-label="Job listings" className="space-y-2.5">
            {jobs.map((job) => <JobListingCard key={job.id} job={job} selected={job.id === selected.id} detailsId={detailsId}
              onSelect={(event) => selectJob(job.id, event.currentTarget)}
              footerAction={canPublish && <Link to={applicantsPath(job.id)} aria-label={`Applied Users for ${job.title}`} title={`Applied Users for ${job.title}`}
                className={`${secondary} max-sm:size-11 max-sm:px-0`}>
                <UsersRound aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Applied Users</span>
              </Link>} />)}
          </ul>
          <div className={`${surface} overflow-hidden [&>nav]:border-t-0 max-sm:[&_nav_button]:min-h-11 max-sm:[&_nav_button]:min-w-11 @3xl:[&>nav]:flex-col @3xl:[&>nav]:items-stretch`}>
            <TablePagination label="Job pages" itemName="job" page={currentPage} pageSize={pageSize} pageSizeLabel="Jobs per page" pageSizeOptions={pageSizes}
              data={{ items: jobs, page: currentPage, pageSize, total: filtered.length, totalPages }}
              onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
          </div>
        </div>
        <JobDetails key={selected.id} job={selected} id={detailsId} headingRef={headingRef}
          applicantsHref={canPublish ? applicantsPath(selected.id) : undefined}
          onEdit={() => setEditorJob(selected)} actionBusy={actionBusy}
          onAction={canPublish ? (action) => setConfirmation({ job: selected, action, reason: '' }) : undefined} />
      </div> : loading ? <ListRowsSkeleton label="Loading job listings" className={`${surface} p-2`} /> : <div className={`${surface} space-y-3 p-6 text-center`}>
        <p role="status" className={`text-sm ${muted}`}>No jobs match these filters.</p>
        <button type="button" onClick={resetFilters} className={secondary}>Clear filters</button>
      </div>}
    </section>
  );
}
