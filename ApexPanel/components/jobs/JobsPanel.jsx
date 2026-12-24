import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, ChevronRight, ExternalLink, Link2, Mail, MapPin, Phone, Plus, Search, UsersRound } from 'lucide-react';
import { getJobCountry, isJobUuid, isRemoteJob } from '../../../backend/shared/jobListings.js';
import { ListRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { countryNames } from '../../../frontend/src/utils/countryRegions';
import { formatJobPosted, jobApplicationMailto, PTE_JOB_LISTINGS, publicJobPath } from '../../../frontend/src/jobs/pteJobs.js';
import JobSocialLinks from '../../../frontend/src/jobs/JobSocialLinks';
import usePublishedJobs from '../../../frontend/src/jobs/usePublishedJobs';
import { notify } from '../../../frontend/src/notifications';
import { apiRequest } from '../../services/adminApiRequest';
import JobEditorDialog, { JobCountryField } from './JobEditorDialog';
import JobApplicationsDialog from './JobApplicationsDialog';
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

function JobCard({ job, selected, detailsId, onSelect }) {
  const color = selected
    ? 'border-theme-primary bg-theme-accent-soft ring-1 ring-theme-primary/20 dark:border-theme-dark-accent dark:bg-theme-primary/15 dark:ring-theme-dark-accent/20'
    : 'border-slate-200 bg-white hover:border-theme-primary/50 dark:border-zinc-800 dark:bg-[#14171c]';
  return (
    <li className="min-w-0">
      <button type="button" aria-pressed={selected} aria-controls={detailsId} onClick={onSelect}
        className={`group flex w-full cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition-colors ${color} ${focus}`}>
        <span className="min-w-0 flex-1 space-y-2">
          <span className="block break-words text-sm font-bold leading-snug">{job.title}</span>
          <span className={`block break-words text-xs ${muted}`}>{job.company} · {job.location}</span>
          <span className={`line-clamp-2 text-xs leading-relaxed ${muted}`}>{job.description}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="rounded-md bg-slate-100 px-2 py-1 font-semibold dark:bg-zinc-800">{job.type}</span>
            <span className={muted}>{formatJobPosted(job.postedDaysAgo)}</span>
          </span>
        </span>
        <ChevronRight aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${muted} group-aria-pressed:text-theme-primary dark:group-aria-pressed:text-theme-dark-accent`} />
      </button>
      <div className="px-2 empty:hidden [&:not(:empty)]:pt-1.5"><JobSocialLinks job={job} /></div>
    </li>
  );
}

function JobDetails({ job, id, headingRef, onApplications, onSetCountry }) {
  const [countryCode, setCountryCode] = useState('');
  const [savingCountry, setSavingCountry] = useState(false);
  const [countryError, setCountryError] = useState('');
  const jobCountry = getJobCountry(job);

  async function saveCountry(event) {
    event.preventDefault();
    if (savingCountry || !countryCode) return;
    setSavingCountry(true);
    setCountryError('');
    try {
      await onSetCountry(countryCode);
    } catch (error) {
      setCountryError(error.message || 'Could not save the job country.');
    } finally {
      setSavingCountry(false);
    }
  }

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
          <button type="button" onClick={copyLink} aria-label="Copy job link" title="Copy job link"
            className={`${secondary} size-11 shrink-0 px-0`}>
            <Link2 aria-hidden="true" className="size-4" />
          </button>
        </div>
        <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm ${muted}`}>
          <span className="font-semibold">{job.company}</span>
          <span className="inline-flex items-center gap-1"><MapPin aria-hidden="true" className="size-4 shrink-0" />{job.location}</span>
          {jobCountry && <span>Applications in {countryNames.of(jobCountry)}</span>}
        </p>
      </header>

      <div className="space-y-5 p-4 sm:p-5">
        {onSetCountry && !isRemoteJob(job) && !jobCountry && <form onSubmit={saveCountry} className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-zinc-700">
          <p className={`text-xs ${muted}`}>Choose the country where applicants can apply for this job.</p>
          <JobCountryField value={countryCode} onChange={setCountryCode} disabled={savingCountry} />
          {countryError && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{countryError}</p>}
          <button type="submit" className={secondary} disabled={!countryCode || savingCountry}>Save country</button>
        </form>}
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {[
            ['Compensation', job.salary || 'Not specified'], ['Experience', job.experience || 'Not specified'], ['Posted', formatJobPosted(job.postedDaysAgo)],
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
          {onApplications && <button type="button" aria-haspopup="dialog" className={secondary} onClick={onApplications}>
            <UsersRound aria-hidden="true" className="size-4" /> Applications
          </button>}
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
  const { jobs: publishedJobs, loading, loadError, addPublishedJob } = usePublishedJobs();
  const [editorOpen, setEditorOpen] = useState(false);
  const [applicationsJob, setApplicationsJob] = useState(null);
  const [draftSearch, setDraftSearch] = useState('');
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState('');
  const [posted, setPosted] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(pageSizes[0]);
  const [selectedId, setSelectedId] = useState(null);

  const listings = [...publishedJobs, ...PTE_JOB_LISTINGS];
  const locations = [...new Set(listings.map(({ location }) => location))].sort();
  const filtered = listings.filter((job) => (
    (!location || job.location === location) && (!posted || job.postedDaysAgo <= Number(posted)) &&
    (!search || [job.title, job.company, job.description, job.location].some((text) => text.toLowerCase().includes(search)))
  ));
  const jobs = filtered.slice((page - 1) * pageSize, page * pageSize);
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
    setPage(1);
  }

  async function publishJob(draft) {
    const job = await apiRequest('/api/cms/jobs', { method: 'POST', body: JSON.stringify(draft) });
    addPublishedJob(job);
    resetFilters();
    setSelectedId(job.id);
    setEditorOpen(false);
    notify.success('Job published on the public job board.');
  }

  async function updateJobCountry(job, countryCode) {
    const saved = await apiRequest(`/api/cms/jobs/${encodeURIComponent(job.id)}/country`, {
      method: 'PATCH', body: JSON.stringify({ countryCode }),
    });
    addPublishedJob(saved);
    notify.success('Job country saved.');
  }

  return (
    <section className="@container min-w-0 space-y-4" aria-labelledby="jobs-heading">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="jobs-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Jobs</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={publicJobPath()} aria-label="Public job board" title="Public job board" className={`${secondary} max-sm:size-11 max-sm:px-0`}>
            <ExternalLink aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Public job board</span>
          </Link>
          {canPublish && <button type="button" aria-haspopup="dialog" className={primary} onClick={() => setEditorOpen(true)}>
            <Plus aria-hidden="true" className="size-4" /> Add Job
          </button>}
        </div>
      </header>
      {canPublish && editorOpen && <JobEditorDialog onPublish={publishJob} onClose={() => setEditorOpen(false)} />}
      {canPublish && applicationsJob && <JobApplicationsDialog job={applicationsJob} onClose={() => setApplicationsJob(null)} />}
      {loadError && <p role="status" className={`text-sm ${muted}`}>Recently published jobs could not be loaded.</p>}

      <form aria-label="Filter jobs" className={`${surface} grid gap-3 p-3.5 @xs:grid-cols-2 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] @3xl:items-end`}
        onSubmit={(event) => { event.preventDefault(); setSearch(draftSearch.trim().toLowerCase()); setPage(1); }}>
        <label className="block min-w-0 space-y-1 text-xs font-semibold @xs:col-span-2 @3xl:col-span-1">
          <span>Search jobs</span>
          <input type="search" className={field} placeholder="Job title, company or keyword" value={draftSearch}
            onChange={(event) => {
              setDraftSearch(event.target.value);
              if (!event.target.value) { setSearch(''); setPage(1); }
            }} />
        </label>
        <label className="block min-w-0 space-y-1 text-xs font-semibold">
          <span>Location</span>
          <select className={field} value={location} onChange={(event) => { setLocation(event.target.value); setPage(1); }}>
            <option value="">All locations</option>
            {locations.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="block min-w-0 space-y-1 text-xs font-semibold">
          <span>Posted</span>
          <select className={field} value={posted} onChange={(event) => { setPosted(event.target.value); setPage(1); }}>
            {postedOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <button type="submit" className={`${primary} @xs:col-span-2 @3xl:col-span-1`}><Search aria-hidden="true" className="size-4" /> Search</button>
      </form>

      {selected ? <div className="grid min-w-0 items-start gap-4 @3xl:grid-cols-[minmax(16rem,2fr)_minmax(0,3fr)]">
        <div className="min-w-0 space-y-3">
          <ul aria-label="Job listings" className="space-y-2.5">
            {jobs.map((job) => <JobCard key={job.id} job={job} selected={job.id === selected.id} detailsId={detailsId}
              onSelect={(event) => selectJob(job.id, event.currentTarget)} />)}
          </ul>
          <div className={`${surface} overflow-hidden [&>nav]:border-t-0 max-sm:[&_nav_button]:min-h-11 max-sm:[&_nav_button]:min-w-11 @3xl:[&>nav]:flex-col @3xl:[&>nav]:items-stretch`}>
            <TablePagination label="Job pages" itemName="job" page={page} pageSize={pageSize} pageSizeLabel="Jobs per page" pageSizeOptions={pageSizes}
              data={{ items: jobs, page, pageSize, total: filtered.length, totalPages: Math.ceil(filtered.length / pageSize) }}
              onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
          </div>
        </div>
        <JobDetails key={selected.id} job={selected} id={detailsId} headingRef={headingRef}
          onApplications={canPublish ? () => setApplicationsJob(selected) : undefined}
          onSetCountry={canPublish && isJobUuid(selected.id) ? (country) => updateJobCountry(selected, country) : undefined} />
      </div> : loading ? <ListRowsSkeleton label="Loading job listings" className={`${surface} p-2`} /> : <div className={`${surface} space-y-3 p-6 text-center`}>
        <p role="status" className={`text-sm ${muted}`}>No jobs match these filters.</p>
        <button type="button" onClick={resetFilters} className={secondary}>Clear filters</button>
      </div>}
    </section>
  );
}
