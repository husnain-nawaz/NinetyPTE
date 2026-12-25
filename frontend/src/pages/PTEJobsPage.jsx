import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { JOB_TYPES } from '../../../backend/shared/jobListings.js';
import { publicJobPath } from '../jobs/pteJobs.js';
import JobApplicationDialog from '../jobs/JobApplicationDialog';
import JobApplicationLimitDialog from '../jobs/JobApplicationLimitDialog';
import JobListingCard, { JobListingCardsSkeleton } from '../jobs/JobListingCard';
import JobLocationFilter from '../jobs/JobLocationFilter';
import PublicJobDetails, { PublicJobDetailsSkeleton } from '../jobs/PublicJobDetails';
import SubmittedJobApplicationDialog from '../jobs/SubmittedJobApplicationDialog';
import { getJobApplicationAvailability, getJobApplicationStatus } from '../jobs/jobApplicationApi';
import pollJobData from '../jobs/pollJobData';
import FilterDropdown from '../components/common/FilterDropdown';
import { Shimmer } from '../components/common/LoadingSkeleton';
import usePublishedJobs from '../jobs/usePublishedJobs';
import { useStoredAuthUser } from '../hooks/useStoredAuthUser';
import { restoreOrVerifySession } from '../utils/auth';
import { notify } from '../notifications';
import { 
  Search, 
  Briefcase,
  Share2, 
  CheckCircle2, 
  ChevronRight, 
  ChevronLeft, 
  X, 
  PlusCircle, 
  Filter,
  Check
} from 'lucide-react';

const postedOptions = [['', 'Posted Date'], ['1', 'Past 24 Hours'], ['7', 'Past Week'], ['30', 'Past Month']];
const jobsFilterField = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100';
const jobsPerPage = 8;
const pageButton = 'inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold focus-visible:outline-2 focus-visible:outline-theme-primary enabled:cursor-pointer disabled:opacity-40';
const pageHover = 'enabled:hover:bg-slate-100 dark:enabled:hover:bg-zinc-800';

export default function PTEJobsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useStoredAuthUser();
  const detailsId = useId();
  const detailsRef = useRef(null);
  const listingsRef = useRef(null);
  const applicationPreviewButton = useRef(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const selectedJobId = searchParams.get('job');
  const [copiedId, setCopiedId] = useState(null);
  const [pageSelection, setPageSelection] = useState(null);
  const [isPostJobModalOpen, setIsPostJobModalOpen] = useState(false);
  const [openedApplication, setOpenedApplication] = useState(null);
  const [limitedJobId, setLimitedJobId] = useState(null);
  const [applicationPreview, setApplicationPreview] = useState(null);
  const [applicationStatus, setApplicationStatus] = useState(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [postJobSuccess, setPostJobSuccess] = useState(false);

  // Post Job Form State
  const [newJobForm, setNewJobForm] = useState({
    title: '',
    company: '',
    location: 'Remote Work',
    type: 'Remote Work',
    email: '',
    phone: '',
    salary: '',
    description: ''
  });

  const { jobs: publishedJobs, loading: jobsLoading } = usePublishedJobs(false, { retry: true });
  const [localJobs, setLocalJobs] = useState([]);
  const jobs = useMemo(() => [...localJobs, ...publishedJobs], [localJobs, publishedJobs]);
  const locations = new Map();
  for (const job of jobs) {
    const label = job.location?.trim();
    if (label && !locations.has(label.toLowerCase())) locations.set(label.toLowerCase(), label);
  }
  const selectedLocation = locations.has(locationFilter) ? locationFilter : '';

  // Filtered jobs logic
  const filteredJobs = useMemo(() => {
    const postedDays = Number(dateFilter);
    return jobs.filter(job => {
      const matchesSearch = 
        job.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        job.company.toLowerCase().includes(searchTerm.toLowerCase()) ||
        job.description.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesLocation = 
        !selectedLocation || job.location?.trim().toLowerCase() === selectedLocation;

      const matchesType = 
        typeFilter === 'All' || 
        job.type.toLowerCase().includes(typeFilter.toLowerCase());

      const matchesDate = !dateFilter || job.postedDaysAgo < postedDays;

      return matchesSearch && matchesLocation && matchesType && matchesDate;
    });
  }, [jobs, searchTerm, selectedLocation, typeFilter, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / jobsPerPage));
  const selectedJobIndex = filteredJobs.findIndex((job) => String(job.id) === selectedJobId);
  const selectedJobPage = Math.floor(Math.max(0, selectedJobIndex) / jobsPerPage) + 1;
  const listingPage = pageSelection?.jobId === selectedJobId ? pageSelection : null;
  const currentPage = Math.min(listingPage?.number ?? selectedJobPage, totalPages);
  const firstJobIndex = (currentPage - 1) * jobsPerPage;
  const pageJobs = filteredJobs.slice(firstJobIndex, firstJobIndex + jobsPerPage);
  const positionRange = pageJobs.length === 1 ? firstJobIndex + 1 : `${firstJobIndex + 1}–${firstJobIndex + pageJobs.length}`;
  const pageNumbers = [...new Set([1, currentPage - 1, currentPage, currentPage + 1, totalPages])]
    .filter((number) => number >= 1 && number <= totalPages);

  // Selected Job Details Object
  const activeJob = jobs.find((job) => String(job.id) === selectedJobId);
  const activeJobId = activeJob?.id;
  const displayedJobId = activeJobId ?? (jobsLoading ? selectedJobId : null);
  const returnToApplication = searchParams.get('apply') === '1' && !activeJob?.localOnly;
  const applicationJob = openedApplication ?? (returnToApplication ? activeJob : null);
  const applicationJobId = activeJob?.localOnly ? null : activeJobId;
  const accountId = user?.id;
  const currentStatus = applicationStatus?.jobId === applicationJobId && applicationStatus?.accountId === accountId ? applicationStatus : null;
  const alreadyApplied = currentStatus?.applied === true;
  const showLimit = Boolean(activeJob && (limitedJobId === activeJobId || (returnToApplication && currentStatus?.limitReached && !alreadyApplied)));
  const checkingApplication = Boolean(applicationJobId && (accountId == null ? !sessionChecked : !currentStatus));

  if (applicationStatus && !currentStatus) setApplicationStatus(null);
  if (listingPage && listingPage.number > totalPages) setPageSelection({ jobId: selectedJobId, number: totalPages });

  useEffect(() => {
    if (!applicationJobId || accountId != null || sessionChecked) return;
    let active = true;
    function finish() {
      if (active) setSessionChecked(true);
    }
    restoreOrVerifySession().then(finish, finish);
    return () => { active = false; };
  }, [applicationJobId, accountId, sessionChecked]);

  useEffect(() => {
    if (!applicationJobId || accountId == null) return;
    return pollJobData((signal) => getJobApplicationStatus(applicationJobId, signal), ({ alreadyApplied: applied, limitReached }) => {
      if (!applied && alreadyApplied) setApplicationPreview(null);
      setApplicationStatus((previous) => {
        if (previous?.jobId === applicationJobId && previous.accountId === accountId) {
          // A successful local submission can arrive before an older status request completes.
          if ((previous.applied === applied && previous.limitReached === limitReached) || (previous.applied && !alreadyApplied)) return previous;
        }
        return { jobId: applicationJobId, accountId, applied, limitReached };
      });
    }, { refreshMs: 30_000 });
  }, [applicationJobId, accountId, alreadyApplied]);

  useEffect(() => {
    if (!alreadyApplied || !returnToApplication) return;
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete('apply');
      return next;
    }, { replace: true, preventScrollReset: true });
  }, [alreadyApplied, returnToApplication, setSearchParams]);

  useEffect(() => {
    const details = detailsRef.current;
    if (!details || displayedJobId == null) return undefined;
    details.scrollTop = 0;
    if (!window.matchMedia('(max-width: 1023px)').matches) return undefined;
    const frame = requestAnimationFrame(() => details.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [displayedJobId]);

  function selectJob(id) {
    setApplicationPreview(null);
    setLimitedJobId(null);
    setPageSelection({ jobId: id == null ? null : String(id), number: currentPage });
    const next = new URLSearchParams(searchParams);
    if (id == null) next.delete('job');
    else next.set('job', String(id));
    next.delete('apply');
    setSearchParams(next, { replace: true, preventScrollReset: true });
    if (id != null && String(id) === selectedJobId && window.matchMedia('(max-width: 1023px)').matches) {
      detailsRef.current?.scrollIntoView({ block: 'start' });
    }
  }

  function changeFilter(setFilter, value) {
    setFilter(value);
    setPageSelection({ jobId: selectedJobId, number: 1 });
    listingsRef.current.scrollTop = 0;
  }

  function goToPage(number) {
    if (number < 1 || number > totalPages || number === currentPage) return;
    setPageSelection({ jobId: selectedJobId, number });
    const listings = listingsRef.current;
    listings.scrollTop = 0;
    listings.focus({ preventScroll: true });
    if (window.matchMedia('(max-width: 1023px)').matches) listings.scrollIntoView({ block: 'start' });
  }

  function signInForJob(job, apply = false) {
    const [pathname, search] = publicJobPath(job.id).split('?');
    navigate('/login', { state: { from: { pathname, search: `?${search}${apply ? '&apply=1' : ''}` } } });
  }

  async function beginApplication(job) {
    try {
      const { limitReached } = await getJobApplicationAvailability(job.id);
      if (limitReached) { showApplicationLimit(job.id); return; }
    } catch (error) {
      notify.error(error.message || 'Could not check job availability. Try again.');
      return;
    }
    const account = await restoreOrVerifySession().catch(() => null);
    if (!account) { signInForJob(job, true); return; }
    setOpenedApplication(job);
  }

  function closeApplication() {
    setOpenedApplication(null);
    if (searchParams.has('apply')) {
      const next = new URLSearchParams(searchParams);
      next.delete('apply');
      setSearchParams(next, { replace: true, preventScrollReset: true });
    }
  }

  function showApplicationLimit(jobId) {
    closeApplication();
    setLimitedJobId(jobId);
  }

  function markApplied(jobId, applicantId) {
    setApplicationStatus({ jobId, accountId: applicantId, applied: true });
    closeApplication();
    requestAnimationFrame(() => applicationPreviewButton.current?.focus({ preventScroll: true }));
  }

  function contactProps(job, href, external = false) {
    if (user) return { href, onClick: (event) => event.stopPropagation(), ...(external && { target: '_blank', rel: 'noopener noreferrer' }) };
    return { href: '/login', onClick: (event) => {
      event.preventDefault();
      event.stopPropagation();
      signInForJob(job);
    } };
  }

  const handleShare = async (job) => {
    try {
      await navigator.clipboard.writeText(new URL(publicJobPath(job.id), window.location.origin).href);
      setCopiedId(job.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      notify.error('Could not copy the job link.');
    }
  };

  const handlePostJobSubmit = (e) => {
    e.preventDefault();
    const newEntry = {
      id: Date.now(),
      localOnly: true,
      title: newJobForm.title || 'PTE Coaching Specialist',
      company: newJobForm.company || 'Partner Academy',
      email: newJobForm.email || 'jobs@ninetypte.com',
      phone: newJobForm.phone || '+61 400000000',
      description: newJobForm.description || 'Exciting opportunity for a PTE trainer to join our expanding team.',
      type: newJobForm.type,
      location: newJobForm.location,
      postedDaysAgo: 0,
      salary: newJobForm.salary || 'Negotiable',
      experience: '1+ years',
      requirements: [
        'PTE Academic or Core teaching experience',
        'Excellent student engagement and communication skills'
      ],
      responsibilities: [
        'Deliver structured mock tests and provide actionable diagnostics'
      ]
    };
    setLocalJobs((current) => [newEntry, ...current]);
    setPostJobSuccess(true);
    setTimeout(() => {
      setIsPostJobModalOpen(false);
      setPostJobSuccess(false);
      selectJob(newEntry.id);
    }, 1800);
  };

  return (
    <div className="min-h-screen bg-white text-slate-800 font-sans selection:bg-cyan-500 selection:text-white">
      
      {/* ========================================================================= */}
      {/* 1. HERO HEADER SECTION (1:1 with user screenshot)                         */}
      {/* ========================================================================= */}
      <section className="pt-10 pb-6 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 text-center space-y-4">
          
          {/* Main Title: PTE in Slate, Job Listing in Cyan */}
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight">
            PTE <span className="text-[#00c2cb]">Job Listing</span>
          </h1>

          {/* Subtitle / Advisory Disclaimer matching user screenshot 1:1 */}
          <p className="max-w-4xl mx-auto text-xs sm:text-sm text-slate-600 leading-relaxed font-normal">
            If you&apos;re seeking a position as a PTE trainer, feel free to apply directly to any of the job opportunities listed below. Please note, this page is intended solely to help connect job seekers with institutes. NinetyPTE does not guarantee placements and cannot be held liable for any outcomes.
          </p>

          {/* Action Row for Recruiters */}
          <div className="pt-2 flex justify-center">
            <button
              onClick={() => setIsPostJobModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-cyan-50 hover:bg-cyan-100 text-[#00c2cb] text-xs font-bold border border-cyan-200 transition cursor-pointer active:scale-95 shadow-2xs"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Are you an Institute or Recruiter? Post a Job Free</span>
            </button>
          </div>

        </div>
      </section>

      {/* ========================================================================= */}
      {/* 2. SEARCH & FILTER BAR (1:1 with user screenshot)                         */}
      {/* ========================================================================= */}
      <section className="py-4 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          
          <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row items-stretch md:items-center gap-3">
            
            {/* Search Input */}
            <div className="flex-1 relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => changeFilter(setSearchTerm, event.target.value)}
                placeholder="Search PTE Job Listings"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:border-[#00c2cb] focus:ring-1 focus:ring-[#00c2cb] text-xs sm:text-sm placeholder:text-slate-400 font-medium"
              />
            </div>

            {/* Location Dropdown */}
            <div className="w-full md:w-48">
              <JobLocationFilter locations={locations} value={selectedLocation} onChange={(value) => changeFilter(setLocationFilter, value)} hideLabel fieldClassName={jobsFilterField} />
            </div>

            {/* Posted Date Dropdown */}
            <div className="w-full md:w-44">
              <FilterDropdown label="Posted Date" title="Filter jobs by posted date" options={postedOptions} value={dateFilter}
                onChange={(value) => changeFilter(setDateFilter, value)} hideLabel fieldClassName={jobsFilterField} />
            </div>

            {/* Search Button */}
            <button
              onClick={() => {}}
              className="px-8 py-2.5 rounded-xl bg-[#00c2cb] hover:bg-[#00a8b5] text-white font-extrabold text-xs sm:text-sm shadow-xs transition active:scale-95 cursor-pointer shrink-0"
            >
              Search
            </button>

          </div>

          {/* Quick Filter Pills Row */}
          <div className="pt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400 font-semibold mr-1 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Filter by:
            </span>
            {['All', ...JOB_TYPES].map((type) => (
              <button
                key={type}
                onClick={() => changeFilter(setTypeFilter, type)}
                className={`px-3 py-1 rounded-full font-bold transition cursor-pointer ${
                  typeFilter === type
                    ? 'bg-[#00c2cb] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {type}
              </button>
            ))}
            <div className="ml-auto flex min-h-4 min-w-28 items-center justify-end font-medium text-slate-400">
              {jobsLoading ? <Shimmer className="h-3 w-24" /> : totalPages > 1
                ? `Showing ${positionRange} of ${filteredJobs.length} positions`
                : `Showing ${filteredJobs.length} ${filteredJobs.length === 1 ? 'position' : 'positions'}`}
            </div>
          </div>

        </div>
      </section>

      {/* ========================================================================= */}
      {/* 3. TWO-COLUMN INTERACTIVE JOB DIRECTORY (1:1 with user screenshot)        */}
      {/* ========================================================================= */}
      <section className="py-6 bg-white pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            
            {/* ------------------------------------------------------------------- */}
            {/* LEFT COLUMN: LIST OF JOB CARDS (1:1 styling from user screenshot)   */}
            {/* ------------------------------------------------------------------- */}
            <div ref={listingsRef} role="region" aria-label="Job listings" tabIndex={0} className="min-w-0 scroll-mt-24 space-y-4 p-1 focus-visible:outline-2 focus-visible:outline-theme-primary dark:text-zinc-100 lg:col-span-5 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:pr-2 lg:[scrollbar-gutter:stable]">
              {pageJobs.length > 0 ? <ul className="space-y-2.5">
                {pageJobs.map((job) => (
                  <JobListingCard key={job.id} job={job} selected={activeJob?.id === job.id} detailsId={detailsId}
                    onSelect={() => selectJob(job.id)} getContactProps={(href, external) => contactProps(job, href, external)}
                    trailingAction={<button type="button" onClick={() => handleShare(job)}
                      aria-label={copiedId === job.id ? 'Link copied' : 'Copy job link'} title={copiedId === job.id ? 'Link copied' : 'Copy job link'}
                      className="absolute top-2 right-2 grid size-11 cursor-pointer place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-theme-primary sm:size-8 dark:text-zinc-400 dark:hover:bg-zinc-800">
                      {copiedId === job.id ? <Check aria-hidden="true" className="size-4 text-emerald-600" /> : <Share2 aria-hidden="true" className="size-4" />}
                    </button>}
                  />
                ))}
              </ul> : jobsLoading ? <JobListingCardsSkeleton /> : (
                <p role="status" className="rounded-xl border border-slate-200 p-4 text-sm text-slate-600 dark:border-zinc-800 dark:text-zinc-400">
                  No active jobs match these filters.
                </p>
              )}

              {totalPages > 1 && (
                <nav aria-label="Job listing pages" className="flex items-center justify-between gap-1 border-t border-slate-200 pt-2 text-xs text-slate-600 dark:border-zinc-800 dark:text-zinc-300">
                  <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => goToPage(currentPage - 1)}
                    className={`${pageButton} ${pageHover} min-h-11 min-w-11`}>
                    <ChevronLeft aria-hidden="true" className="size-4" />
                    <span className="hidden xl:inline">Previous</span>
                  </button>
                  <span className="font-semibold tabular-nums sm:hidden">Page {currentPage} of {totalPages}</span>
                  <div className="hidden items-center gap-1 sm:flex">
                    {pageNumbers.map((number, index) => (
                      <Fragment key={number}>
                        {index > 0 && number - pageNumbers[index - 1] > 1 && <span aria-hidden="true" className="px-0.5">…</span>}
                        <button type="button" aria-label={`Page ${number}`} aria-current={number === currentPage ? 'page' : undefined}
                          onClick={() => goToPage(number)} className={`${pageButton} min-h-9 min-w-9 px-1 tabular-nums ${number === currentPage ? 'bg-theme-primary text-theme-on-primary' : pageHover}`}>
                          {number}
                        </button>
                      </Fragment>
                    ))}
                  </div>
                  <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => goToPage(currentPage + 1)}
                    className={`${pageButton} ${pageHover} min-h-11 min-w-11`}>
                    <span className="hidden xl:inline">Next</span>
                    <ChevronRight aria-hidden="true" className="size-4" />
                  </button>
                </nav>
              )}

            </div>

            {/* ------------------------------------------------------------------- */}
            {/* RIGHT COLUMN: DETAIL PREVIEW PANE (1:1 with user screenshot)        */}
            {/* ------------------------------------------------------------------- */}
            <div className={`min-w-0 lg:sticky lg:top-24 lg:col-span-7 ${displayedJobId != null ? 'max-lg:order-first' : ''}`}>
              
              <div ref={detailsRef} id={detailsId} role="region" aria-label="Job details" tabIndex={0}
                className={`scroll-mt-24 rounded-2xl border border-slate-200 bg-white shadow-xs focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-800 dark:bg-[#14171c] lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto ${displayedJobId != null ? 'min-h-80' : ''}`}>
                
                {activeJob ? (
                  <PublicJobDetails job={activeJob} onClose={() => selectJob(null)} onApply={activeJob.localOnly ? undefined : () => beginApplication(activeJob)}
                    alreadyApplied={alreadyApplied} checkingApplication={checkingApplication}
                    onPreviewApplication={() => setApplicationPreview({ jobId: activeJob.id, accountId })} applicationPreviewButtonRef={applicationPreviewButton}
                    getContactProps={(href, external) => contactProps(activeJob, href, external)} />
                ) : jobsLoading && selectedJobId ? <PublicJobDetailsSkeleton /> : (
                  <div className="flex flex-col items-center gap-3 p-8 text-center text-sm text-slate-600 dark:text-zinc-400">
                    <span className="grid size-11 place-items-center rounded-xl bg-theme-accent-soft text-theme-primary dark:bg-theme-primary/15 dark:text-theme-dark-accent">
                      <Briefcase aria-hidden="true" className="size-5" />
                    </span>
                    Select a job to see its details.
                  </div>
                )}

              </div>

            </div>

          </div>

        </div>
      </section>

      {/* ========================================================================= */}
      {/* 4. MODAL: APPLY FOR JOB                                                  */}
      {/* ========================================================================= */}
      {showLimit && <JobApplicationLimitDialog job={activeJob} onClose={() => { setLimitedJobId(null); closeApplication(); }} />}
      {applicationJob && user && currentStatus?.jobId === applicationJob.id && !alreadyApplied && !showLimit && <JobApplicationDialog key={`${applicationJob.id}:${user.id}`} job={applicationJob} user={user}
        onApplied={markApplied} onLimitReached={showApplicationLimit}
        onClose={closeApplication} onSignIn={async () => {
          await restoreOrVerifySession({ force: true }).catch(() => null);
          signInForJob(applicationJob, true);
        }} />}
      {alreadyApplied && applicationPreview?.jobId === activeJobId && applicationPreview?.accountId === accountId && (
        <SubmittedJobApplicationDialog key={`${activeJobId}:${accountId}`} job={activeJob} onClose={() => setApplicationPreview(null)} />
      )}

      {/* ========================================================================= */}
      {/* 5. MODAL: POST A JOB (For Recruiters & Institutes)                         */}
      {/* ========================================================================= */}
      {isPostJobModalOpen && (
        <div data-page-scroll-lock="always" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-100 relative space-y-5">
            
            <button
              onClick={() => setIsPostJobModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-full text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {!postJobSuccess ? (
              <form onSubmit={handlePostJobSubmit} className="space-y-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#00c2cb]">
                    Institute Recruiter Portal
                  </span>
                  <h3 className="text-xl font-black text-slate-900 leading-snug">
                    Post a PTE Vacancy
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Connect with over 1.2M qualified PTE instructors and sales specialists.
                  </p>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Job Title *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. PTE Instructor"
                        value={newJobForm.title}
                        onChange={(e) => setNewJobForm({ ...newJobForm, title: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:border-[#00c2cb]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Institute / Company *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Pioneer Academy"
                        value={newJobForm.company}
                        onChange={(e) => setNewJobForm({ ...newJobForm, company: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:border-[#00c2cb]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Job Type</label>
                      <select
                        value={newJobForm.type}
                        onChange={(e) => setNewJobForm({ ...newJobForm, type: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white"
                      >
                        <option value="Remote Work">Remote Work</option>
                        <option value="Full Time">Full Time</option>
                        <option value="Part Time">Part Time</option>
                        <option value="Contract">Contract</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Location</label>
                      <input
                        type="text"
                        placeholder="e.g. Melbourne / Remote"
                        value={newJobForm.location}
                        onChange={(e) => setNewJobForm({ ...newJobForm, location: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:border-[#00c2cb]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Recruiter Email *</label>
                      <input
                        type="email"
                        required
                        placeholder="hiring@institute.com"
                        value={newJobForm.email}
                        onChange={(e) => setNewJobForm({ ...newJobForm, email: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:border-[#00c2cb]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Phone / WhatsApp</label>
                      <input
                        type="tel"
                        placeholder="+61 / +91..."
                        value={newJobForm.phone}
                        onChange={(e) => setNewJobForm({ ...newJobForm, phone: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:border-[#00c2cb]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Salary / Compensation</label>
                    <input
                      type="text"
                      placeholder="e.g. $40 - $50 / hr or ₹60,000 / month"
                      value={newJobForm.salary}
                      onChange={(e) => setNewJobForm({ ...newJobForm, salary: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:border-[#00c2cb]"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Description & Requirements *</label>
                    <textarea
                      rows={3}
                      required
                      placeholder="Detail the coaching scope, target score bands, student batch size, and hours..."
                      value={newJobForm.description}
                      onChange={(e) => setNewJobForm({ ...newJobForm, description: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:border-[#00c2cb]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-full bg-[#00c2cb] hover:bg-[#00a8b5] text-white font-extrabold text-sm shadow-md transition active:scale-95 cursor-pointer"
                >
                  Preview Job Listing
                </button>
              </form>
            ) : (
              <div className="text-center py-6 space-y-3">
                <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto shadow-2xs">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-black text-slate-900">
                  Job Listing Preview Ready
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
                  Your listing preview is ready. An ApexPanel administrator can publish it on the public job board.
                </p>
              </div>
            )}

          </div>
        </div>
      )}

    </div>
  );
}
