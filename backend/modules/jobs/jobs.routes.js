import { raw, Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { getJobCountry, isJobUuid, isRemoteJob, JOB_APPLICATION_BIN, JOB_APPLICATION_LIMIT_CODE, JOB_RECRUITMENT_COMMENT_LIMIT, JOB_RECRUITMENT_STAGES, JOB_RESUME_LIMIT, JOB_RESUME_MAX_MB,
  normalizeJobApplication, normalizeJobCountry, normalizeJobListing } from '../../shared/jobListings.js';
import { requireAuth, requireSuperAdmin } from '../auth/auth.middleware.js';
import { resolveVisitorCountry } from '../ui-control/visitorCountry.js';
import { discardStagedResume, getRecycledResume, getStoredResume, listStoredResumes, processJobResumes, stageResume } from './jobResumes.js';
import { changeJobStatus, createJobListing, editJobListing, getJob, getJobApplicationAvailability, getSubmittedJobApplication, listJobApplications, listJobHistory, listJobListings,
  listManagedJobs, purgeJobListing, saveJobApplication, setJobCountry } from './jobs.model.js';
import { changeRecycledApplication, getRecruitmentApplication, getRecycledApplication, listRecruitmentApplications, listRecruitmentJobs,
  trashApplicationForDeletedJob, trashRecruitmentApplication, updateRecruitmentStage } from './recruitment.model.js';

const jobsRouter = Router();
const limitUploads = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 24, keyGenerator: (req) => String(req.user.id),
  message: { success: false, message: 'Too many CV uploads. Try again later.' },
});

jobsRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

function readPage(value) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 && page < 1_000_000 ? page : 1;
}

function readRevision(value) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw Object.assign(new Error('Refresh the job before making changes.'), { statusCode: 400 });
  }
  return value;
}

function readApplicationJobId(value) {
  if (typeof value === 'string' && /^[a-z0-9-]{1,36}$/i.test(value)) return value.toLowerCase();
  throw Object.assign(new Error('Choose a valid job.'), { statusCode: 400 });
}

function readApplicantId(value) {
  const id = Number(value);
  if (Number.isInteger(id) && id > 0 && id <= 4_294_967_295) return id;
  throw Object.assign(new Error('Choose a valid applicant.'), { statusCode: 400 });
}

function readSubmissionId(value) {
  if (typeof value === 'string' && value.length > 0 && value.length <= 36) return value;
  throw Object.assign(new Error('Refresh the application before making changes.'), { statusCode: 400 });
}

function jobNotification(req) {
  const reason = req.body?.reason ?? '';
  if (typeof reason !== 'string' || reason.length > JOB_RECRUITMENT_COMMENT_LIMIT) {
    throw Object.assign(new Error(`Enter a reason of up to ${JOB_RECRUITMENT_COMMENT_LIMIT} characters.`), { statusCode: 400 });
  }
  return { editorId: req.user.id, editorName: req.user.name, reason: reason.trim() };
}

function readRecycleId(value) {
  if (isJobUuid(value)) return value;
  throw Object.assign(new Error('Choose a valid application from the Recycle Bin.'), { statusCode: 400 });
}

function readRecycledResume(binSource) {
  return asyncHandler(async (req, res, next) => {
    const file = await getRecycledResume(readRecycleId(req.params.recycleId), binSource, req.query.resumeId);
    return sendResumeFile(res, next, file, req.query.download === '1');
  });
}

function changeApplicationInBin(binSource, restore) {
  return asyncHandler(async (req, res) => {
    const changed = await changeRecycledApplication(readRecycleId(req.params.recycleId), binSource, { restore, ...jobNotification(req) });
    if (!changed) return sendError(res, 'Application not found in the Recycle Bin.', 404);
    if (!restore) setImmediate(() => void processJobResumes());
    return sendSuccess(res, null, restore ? 'Application restored.' : 'Application permanently deleted.');
  });
}

function sendApplicationLimit(res) {
  return sendError(res, 'This job has reached its application limit.', 409, { code: JOB_APPLICATION_LIMIT_CODE });
}

function readApplicationDate(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const day = new Date(`${value}T00:00:00Z`);
    if (Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value) return day;
  }
  throw Object.assign(new Error('Choose a valid application date.'), { statusCode: 400 });
}

const requireEligibleJob = asyncHandler(async (req, res, next) => {
  const jobId = req.params.id.toLowerCase();
  const job = await getJob(jobId);
  if (!job) return sendError(res, 'Job not found.', 404);
  const { countryCode } = await resolveVisitorCountry(req, { requireNetwork: true });
  if (!isRemoteJob(job)) {
    const jobCountry = getJobCountry(job);
    if (!jobCountry) return sendError(res, 'Applications open after the job’s country is confirmed.', 403);
    if (!countryCode) return sendError(res, 'We could not verify your country. Your country must be verified for on-site jobs.', 403);
    if (jobCountry !== countryCode) return sendError(res, 'This job accepts applications from its listed country only.', 403);
  }
  res.locals.applicantCountry = countryCode;
  res.locals.jobId = jobId;
  return next();
});

jobsRouter.get('/', asyncHandler(async (_req, res) => sendSuccess(res, await listJobListings())));

jobsRouter.get('/manage', requireSuperAdmin, asyncHandler(async (_req, res) => sendSuccess(res, await listManagedJobs())));
jobsRouter.get('/:id/history', requireSuperAdmin, asyncHandler(async (req, res) => (
  sendSuccess(res, await listJobHistory(readApplicationJobId(req.params.id), readPage(req.query.page)))
)));

jobsRouter.get('/applicants', requireSuperAdmin, asyncHandler(async (req, res) => {
  const { job, stage, search, from, through, page, pageSize, recycled } = req.query;
  if (stage && (typeof stage !== 'string' || !Object.hasOwn(JOB_RECRUITMENT_STAGES, stage))) {
    return sendError(res, 'Choose a valid recruitment status.');
  }
  const start = readApplicationDate(from);
  const end = readApplicationDate(through);
  if (start && end && start > end) return sendError(res, 'Choose an end date on or after the start date.');
  if (end) end.setUTCDate(end.getUTCDate() + 1);
  return sendSuccess(res, await listRecruitmentApplications({
    jobId: job ? readApplicationJobId(job) : '', stage,
    search: typeof search === 'string' ? search.trim().slice(0, 120) : '',
    from: start, before: end, page: readPage(page), pageSize: [10, 20, 50].find((size) => size === Number(pageSize)) || 20,
    recycled: recycled === '1',
  }));
}));

jobsRouter.get('/applicants/job-options', requireSuperAdmin, asyncHandler(async (req, res) => {
  const { search, page, recycled } = req.query;
  return sendSuccess(res, await listRecruitmentJobs({
    search: typeof search === 'string' ? search.trim().slice(0, 120) : '', page: readPage(page), recycled: recycled === '1',
  }));
}));

jobsRouter.get('/applicants/recycle-bin/:recycleId', requireSuperAdmin, asyncHandler(async (req, res) => {
  const application = await getRecycledApplication(readRecycleId(req.params.recycleId));
  return application ? sendSuccess(res, application) : sendError(res, 'Application not found in the Recycle Bin.', 404);
}));

jobsRouter.get('/applicants/recycle-bin/:recycleId/resume', requireSuperAdmin, readRecycledResume(JOB_APPLICATION_BIN.appliedUsers));
jobsRouter.patch('/applicants/recycle-bin/:recycleId', requireSuperAdmin, changeApplicationInBin(JOB_APPLICATION_BIN.appliedUsers, true));
jobsRouter.delete('/applicants/recycle-bin/:recycleId', requireSuperAdmin, changeApplicationInBin(JOB_APPLICATION_BIN.appliedUsers, false));

jobsRouter.get('/applicants/:jobId/:userId', requireSuperAdmin, asyncHandler(async (req, res) => {
  const application = await getRecruitmentApplication(readApplicationJobId(req.params.jobId), readApplicantId(req.params.userId));
  return application ? sendSuccess(res, application) : sendError(res, 'Application not found.', 404);
}));

jobsRouter.patch('/applicants/:jobId/:userId', requireSuperAdmin, asyncHandler(async (req, res) => {
  const { stage, comment = '', revision, submissionId } = req.body || {};
  if (typeof stage !== 'string' || !Object.hasOwn(JOB_RECRUITMENT_STAGES, stage)) return sendError(res, 'Choose a valid recruitment status.');
  if (typeof comment !== 'string' || comment.trim().length > JOB_RECRUITMENT_COMMENT_LIMIT) {
    return sendError(res, `Enter a comment of up to ${JOB_RECRUITMENT_COMMENT_LIMIT} characters.`);
  }
  const updated = await updateRecruitmentStage({
    jobId: readApplicationJobId(req.params.jobId), userId: readApplicantId(req.params.userId), editorId: req.user.id, editorName: req.user.name,
    stage, comment: comment.trim(), revision: readRevision(revision), submissionId: readSubmissionId(submissionId),
  });
  return updated ? sendSuccess(res, updated, 'Application updated and notification sent.') : sendError(res, 'Application not found.', 404);
}));

jobsRouter.delete('/applicants/:jobId/:userId', requireSuperAdmin, asyncHandler(async (req, res) => {
  const { revision, submissionId } = req.body || {};
  const trashed = await trashRecruitmentApplication({
    jobId: readApplicationJobId(req.params.jobId), userId: readApplicantId(req.params.userId),
    revision: readRevision(revision), submissionId: readSubmissionId(submissionId),
    ...jobNotification(req),
  });
  return trashed ? sendSuccess(res, null, 'Application moved to the Recycle Bin.') : sendError(res, 'Application not found.', 404);
}));

jobsRouter.post('/', requireSuperAdmin, asyncHandler(async (req, res) => {
  const id = typeof req.body?.id === 'string' ? req.body.id.toLowerCase() : '';
  if (!isJobUuid(id)) return sendError(res, 'A valid job ID is required.');
  const { job, error } = normalizeJobListing(req.body);
  if (error) return sendError(res, error);
  const saved = await createJobListing(id, job, { editorId: req.user.id, editorName: req.user.name });
  return saved ? sendSuccess(res, saved, 'Job published.', 201) : sendError(res, 'This job ID is already in use.', 409);
}));

jobsRouter.put('/:id', requireSuperAdmin, asyncHandler(async (req, res) => {
  const { job, error } = normalizeJobListing(req.body);
  if (error) return sendError(res, error);
  const saved = await editJobListing(req.params.id.toLowerCase(), readRevision(req.body?.revision), job, jobNotification(req));
  return saved ? sendSuccess(res, saved, 'Job updated.') : sendError(res, 'Job not found.', 404);
}));

jobsRouter.patch('/:id/status', requireSuperAdmin, asyncHandler(async (req, res) => {
  const saved = await changeJobStatus(req.params.id.toLowerCase(), readRevision(req.body?.revision), req.body?.action, jobNotification(req));
  return saved ? sendSuccess(res, saved) : sendError(res, 'Job not found.', 404);
}));

jobsRouter.delete('/:id', requireSuperAdmin, asyncHandler(async (req, res) => {
  const deleted = await purgeJobListing(req.params.id.toLowerCase(), readRevision(req.body?.revision), jobNotification(req));
  return deleted ? sendSuccess(res, deleted, 'Job permanently deleted.') : sendError(res, 'Job not found.', 404);
}));

jobsRouter.get('/resumes', requireSuperAdmin, asyncHandler(async (req, res) => {
  const page = readPage(req.query.page);
  const pageSize = [12, 24, 48].includes(Number(req.query.pageSize)) ? Number(req.query.pageSize) : 12;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 150) : '';
  const sort = ['oldest', 'name', 'reverseName', 'largest', 'smallest'].find((value) => value === req.query.sort);
  return sendSuccess(res, await listStoredResumes({ page, pageSize, search, sort, recycled: req.query.recycled === '1' }));
}));

jobsRouter.get('/resumes/recycle-bin/:recycleId/file', requireSuperAdmin, readRecycledResume(JOB_APPLICATION_BIN.fileManager));
jobsRouter.patch('/resumes/recycle-bin/:recycleId', requireSuperAdmin, changeApplicationInBin(JOB_APPLICATION_BIN.fileManager, true));
jobsRouter.delete('/resumes/recycle-bin/:recycleId', requireSuperAdmin, changeApplicationInBin(JOB_APPLICATION_BIN.fileManager, false));

jobsRouter.delete('/resumes/:resumeId', requireSuperAdmin, asyncHandler(async (req, res) => {
  const { resumeId } = req.params;
  const trashed = isJobUuid(resumeId) && await trashApplicationForDeletedJob(resumeId, jobNotification(req));
  return trashed ? sendSuccess(res, null, 'Application data moved to the File Manager Recycle Bin.') : sendError(res, 'Application data not found.', 404);
}));

function sendResumeFile(res, next, file, download = false) {
  const missing = 'The CV file is missing from storage.';
  if (!file) return sendError(res, missing, 404);
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'self'");
  if (download) res.attachment(file.filename);
  res.type(file.mime_type);
  function sendFrom(index) {
    return res.sendFile(file.paths[index], (error) => {
      if (error?.code === 'ENOENT' && !res.headersSent) {
        if (index + 1 < file.paths.length) return sendFrom(index + 1);
        res.removeHeader('Content-Disposition');
        res.type('json');
        return sendError(res, missing, 404);
      }
      if (error) next(error);
    });
  }
  return sendFrom(0);
}

jobsRouter.get('/resumes/:resumeId/file', requireSuperAdmin, asyncHandler(async (req, res, next) => {
  const id = req.params.resumeId;
  const file = isJobUuid(id) ? await getStoredResume(id) : null;
  return sendResumeFile(res, next, file, req.query.download === '1');
}));

jobsRouter.patch('/:id/country', requireSuperAdmin, asyncHandler(async (req, res) => {
  const countryCode = normalizeJobCountry(req.body?.countryCode);
  if (!countryCode) return sendError(res, 'Choose a valid country.');
  const job = await setJobCountry(req.params.id.toLowerCase(), countryCode, jobNotification(req));
  return job ? sendSuccess(res, job, 'Job country saved.') : sendError(res, 'Job not found.', 404);
}));

jobsRouter.get('/:id/application-status', requireAuth, asyncHandler(async (req, res) => {
  const jobId = req.params.id.toLowerCase();
  if (!await getJob(jobId)) return sendError(res, 'Job not found.', 404);
  return sendSuccess(res, await getJobApplicationAvailability(jobId, req.user.id));
}));

jobsRouter.get('/:id/application-availability', asyncHandler(async (req, res) => {
  const jobId = req.params.id.toLowerCase();
  if (!await getJob(jobId)) return sendError(res, 'Job not found.', 404);
  return sendSuccess(res, await getJobApplicationAvailability(jobId));
}));

jobsRouter.get('/:id/my-application', requireAuth, asyncHandler(async (req, res) => {
  const application = await getSubmittedJobApplication(readApplicationJobId(req.params.id), req.user.id);
  if (!application) return sendError(res, 'Application not found.', 404);
  const { resumeId, ...details } = application;
  return sendSuccess(res, { ...details, hasResume: Boolean(resumeId) });
}));

jobsRouter.get('/:id/my-application/resume', requireAuth, asyncHandler(async (req, res, next) => {
  const jobId = readApplicationJobId(req.params.id);
  const userId = req.user.id;
  const application = await getSubmittedJobApplication(jobId, userId);
  const file = application?.resumeId ? await getStoredResume(application.resumeId, { jobId, userId }) : null;
  return sendResumeFile(res, next, file);
}));

jobsRouter.post('/:id/resume-uploads', requireAuth, limitUploads, requireEligibleJob,
  asyncHandler(async (req, res, next) => {
    const { alreadyApplied, limitReached } = await getJobApplicationAvailability(res.locals.jobId, req.user.id);
    if (alreadyApplied) return sendError(res, 'You already applied for this job.', 409);
    if (limitReached) return sendApplicationLimit(res);
    return next();
  }),
  raw({ type: 'application/octet-stream', limit: JOB_RESUME_LIMIT }),
  asyncHandler(async (req, res) => {
    const saved = await stageResume(res.locals.jobId, req.user.id, res.locals.applicantCountry, req.body, req.query.extension);
    return sendSuccess(res, saved, 'CV uploaded.', 201);
  }),
  (error, _req, res, next) => error.type === 'entity.too.large'
    ? sendError(res, `The CV file must be ${JOB_RESUME_MAX_MB} MB or smaller.`, 413)
    : next(error));

jobsRouter.delete('/:id/resume-uploads/:resumeId', requireAuth, asyncHandler(async (req, res) => {
  const { id, resumeId } = req.params;
  if (isJobUuid(resumeId)) await discardStagedResume(id.toLowerCase(), req.user.id, resumeId);
  return res.sendStatus(204);
}));

jobsRouter.post('/:id/applications', requireAuth, requireEligibleJob, asyncHandler(async (req, res) => {
  const { application, error } = normalizeJobApplication(req.body);
  if (error) return sendError(res, error);
  const { jobId, applicantCountry } = res.locals;
  let created;
  try {
    created = await saveJobApplication(jobId, req.user, application, applicantCountry);
  } catch (error) {
    if (error.code === JOB_APPLICATION_LIMIT_CODE) return sendApplicationLimit(res);
    throw error;
  }
  if (created) setImmediate(() => void processJobResumes());
  return sendSuccess(res, { alreadyApplied: !created }, created ? 'Application submitted.' : 'You already applied for this job.', created ? 201 : 200);
}));

jobsRouter.get('/:id/applications', requireSuperAdmin, asyncHandler(async (req, res) => {
  const id = req.params.id.toLowerCase();
  if (!await getJob(id, { includeHidden: true })) return sendError(res, 'Job not found.', 404);
  return sendSuccess(res, await listJobApplications(id, readPage(req.query.page)));
}));

export default jobsRouter;
