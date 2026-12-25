import { extname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { In, LessThanOrEqual, MoreThan } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { getJobCountry, getJobResumeExtension, isJobUuid, isRemoteJob, JOB_APPLICATION_LIMIT, JOB_APPLICATION_LIMIT_CODE,
  JOB_FIELDS, JOB_LISTING_LIFETIME_DAYS, JOB_SOCIAL_FIELDS } from '../../shared/jobListings.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { PTE_JOB_LISTINGS } from '../../shared/publicJobListings.js';
import { readJobHistory, recordJobHistory } from './jobHistory.js';
import { jobListingNotices, recordJobListingChange } from './jobNotices.js';

let jobTablesReady;
export const STAGED_RESUME_TTL = 24 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
const JOB_LIFETIME_MS = JOB_LISTING_LIFETIME_DAYS * DAY_MS;
const jobEditFields = [...JOB_FIELDS, ...JOB_SOCIAL_FIELDS];
const fieldNames = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });
const sampleJobs = new Map(PTE_JOB_LISTINGS.map(({ id, postedDaysAgo: _postedDaysAgo, ...job }) => [String(id), job]));
const transitions = new Map([
  ['deactivate', ['active', 'inactive']],
  ['reactivate', ['inactive', 'active']],
  ['trash', ['inactive', 'trashed']],
  ['restore', ['trashed', 'inactive']],
]);

export function ensureJobTables() {
  jobTablesReady ??= ensureTables('cms', ['job_listings', 'job_applications', 'job_application_recycle_bin',
    'job_application_updates', 'job_resumes', 'job_board_setup', 'job_listing_history']).then(archiveSampleJobs).catch((error) => {
    jobTablesReady = undefined;
    throw error;
  });
  return jobTablesReady;
}

async function archiveSampleJobs() {
  const source = await getDataSource('cms');
  await source.transaction(async (manager) => {
    const setup = manager.getRepository('job_board_setup');
    // Step 1 installed the legacy examples. Step 2 removes only unedited examples from the job lists.
    if (await setup.existsBy({ id: 2 })) return;
    try {
      await setup.insert({ id: 2 });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') return;
      throw error;
    }
    const listings = manager.getRepository('job_listings');
    const candidates = await listings.find({
      where: { id: In([...sampleJobs.keys()]), status: In(['active', 'inactive']) },
      lock: { mode: 'pessimistic_write' },
    });
    for (const row of candidates) {
      if (!isDeepStrictEqual(parseJsonColumn(row.data_json), sampleJobs.get(row.id))) continue;
      if (row.status === 'active') {
        await listings.update({ id: row.id, status: 'active' }, { status: 'inactive', revision: () => 'revision + 1' });
      }
      await listings.update({ id: row.id, status: 'inactive' }, { status: 'trashed', revision: () => 'revision + 1' });
    }
  });
}

function hasExpired(row, now = Date.now()) {
  return new Date(row.created_at).getTime() + JOB_LIFETIME_MS <= now;
}

export function jobStatus(row, now) {
  return row.status === 'active' && hasExpired(row, now) ? 'inactive' : row.status;
}

function publicListing(row) {
  const postedDaysAgo = Math.max(0, Math.floor((Date.now() - new Date(row.created_at).getTime()) / DAY_MS));
  const job = parseJsonColumn(row.data_json, {});
  return { ...job, countryCode: getJobCountry(job), id: row.id, postedDaysAgo, createdAt: row.created_at };
}

function managedListing(row, now = Date.now()) {
  return { ...publicListing(row), status: jobStatus(row, now), expired: hasExpired(row, now), revision: row.revision };
}

export async function listJobListings() {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const rows = await source.getRepository('job_listings').find({
    where: { status: 'active', created_at: MoreThan(new Date(Date.now() - JOB_LIFETIME_MS)) },
    order: { created_at: 'DESC', id: 'DESC' },
  });
  return rows.map(publicListing);
}

export async function listManagedJobs() {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const rows = await source.getRepository('job_listings').find({ order: { created_at: 'DESC', id: 'DESC' } });
  const now = Date.now();
  return rows.map((row) => managedListing(row, now));
}

export async function listJobHistory(id, page) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  return readJobHistory(source, id, page, Object.values(jobListingNotices).map(({ title }) => title));
}

export async function expireJobListings() {
  await ensureJobTables();
  const source = await getDataSource('cms');
  await source.transaction(async (manager) => {
    const listings = manager.getRepository('job_listings');
    const expired = await listings.find({
      where: { status: 'active', created_at: LessThanOrEqual(new Date(Date.now() - JOB_LIFETIME_MS)) },
      order: { created_at: 'ASC', id: 'ASC' }, take: 25, lock: { mode: 'pessimistic_write' },
    });
    for (const row of expired) {
      await listings.update({ id: row.id }, { status: 'inactive', revision: row.revision + 1 });
      await recordJobListingChange(manager, row, jobListingNotices.expired);
    }
  });
}

export async function createJobListing(id, job, notification) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const data = serializeJsonParam(job);
  return source.transaction(async (manager) => {
    const listings = manager.getRepository('job_listings');
    let inserted = false;
    try {
      await listings.insert({ id, data_json: data });
      inserted = true;
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
    }
    const saved = await listings.findOneByOrFail({ id });
    if (inserted) await recordJobHistory(manager, id, jobListingNotices.publish, notification);
    if (saved.data_json === data) return managedListing(saved);
    const previous = parseJsonColumn(saved.data_json, {});
    const inheritedCountry = getJobCountry(previous);
    return !previous.countryCode && inheritedCountry && serializeJsonParam({ ...previous, countryCode: inheritedCountry }) === data
      ? managedListing(saved) : null;
  });
}

export async function getJob(id, { includeHidden = false } = {}) {
  if (!isJobUuid(id) && !sampleJobs.has(id)) return null;
  await ensureJobTables();
  const source = await getDataSource('cms');
  const listing = await source.getRepository('job_listings').findOneBy({ id });
  return listing && (includeHidden || jobStatus(listing) === 'active') ? publicListing(listing) : null;
}

function conflict(message) {
  return Object.assign(new Error(message), { statusCode: 409 });
}

async function withLockedJob(id, revision, action) {
  if (!isJobUuid(id) && !sampleJobs.has(id)) return null;
  await ensureJobTables();
  const source = await getDataSource('cms');
  return source.transaction(async (manager) => {
    const listings = manager.getRepository('job_listings');
    const row = await listings.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!row) return null;
    if (revision !== undefined && row.revision !== revision) throw conflict('This job has changed. Refresh the list and try again.');
    return action(row, listings, manager);
  });
}

async function updateListing(row, listings, changes) {
  const update = { ...changes, revision: row.revision + 1 };
  await listings.update({ id: row.id }, update);
  return managedListing({ ...row, ...update });
}

export async function setJobCountry(id, countryCode, notification) {
  return withLockedJob(id, undefined, async (row, listings, manager) => {
    if (row.status === 'trashed') throw conflict('Restore this job from the Recycle Bin before editing it.');
    const job = parseJsonColumn(row.data_json, {});
    if (isRemoteJob(job)) return managedListing(row);
    const data = serializeJsonParam({ ...job, countryCode });
    const saved = await updateListing(row, listings, { data_json: data });
    if (getJobCountry(job) !== countryCode) {
      await recordJobListingChange(manager, { ...row, data_json: data }, jobListingNotices.country, notification);
    }
    return saved;
  });
}

export async function editJobListing(id, revision, job, notification) {
  return withLockedJob(id, revision, async (row, listings, manager) => {
    if (row.status === 'trashed') throw conflict('Restore this job from the Recycle Bin before editing it.');
    const previous = parseJsonColumn(row.data_json) ?? {};
    const changed = jobEditFields.filter(({ name, list }) => {
      const empty = list ? [] : '';
      return !isDeepStrictEqual(previous[name] ?? empty, job[name] ?? empty);
    }).map(({ label }) => label.toLowerCase());
    if (getJobCountry(previous) !== getJobCountry(job)) changed.push('country eligibility');
    const data = serializeJsonParam(job);
    const saved = await updateListing(row, listings, { data_json: data });
    if (changed.length) {
      await recordJobListingChange(manager, { ...row, data_json: data }, {
        ...jobListingNotices.edit, message: `The recruitment team updated ${fieldNames.format(changed)} for this posting.`,
      }, notification);
    }
    return saved;
  });
}

export async function changeJobStatus(id, revision, action, notification) {
  const transition = transitions.get(action);
  if (!transition) throw Object.assign(new Error('Choose a valid job action.'), { statusCode: 400 });
  return withLockedJob(id, revision, async (row, listings, manager) => {
    const [from, to] = transition;
    if (jobStatus(row) !== from) {
      throw conflict(action === 'trash' ? 'Make this job inactive before moving it to the Recycle Bin.' : 'This job is no longer in the required status.');
    }
    if (action === 'reactivate' && hasExpired(row)) throw conflict('This job has passed its 30-day listing period.');
    const saved = await updateListing(row, listings, { status: to });
    await recordJobListingChange(manager, row, jobListingNotices[action], notification);
    return saved;
  });
}

export async function purgeJobListing(id, revision, notification) {
  return withLockedJob(id, revision, async (row, listings, manager) => {
    if (row.status !== 'trashed') throw conflict('Move this job to the Recycle Bin before deleting it permanently.');
    await listings.delete({ id });
    await recordJobListingChange(manager, row, jobListingNotices.purge, notification);
    return { id };
  });
}

function filenamePart(value, limit, fallback) {
  const cleaned = String(value ?? '').normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}@.+-]+/gu, '_').replace(/^[._-]+|[._-]+$/g, '');
  let result = '';
  let size = 0;
  for (const character of cleaned) {
    size += Buffer.byteLength(character);
    if (size > limit) break;
    result += character;
  }
  return result || fallback;
}

function resumeFilename(name, email, jobTitle, resumeId, extension) {
  const prefix = `${filenamePart(name, 50, 'applicant')}_`;
  const vacancy = filenamePart(jobTitle, 70, 'job');
  const suffix = `_resume_${vacancy}-${resumeId}${extension}`;
  const safeEmail = filenamePart(email, 210 - Buffer.byteLength(prefix + suffix), 'account');
  return prefix + safeEmail + suffix;
}

export async function jobApplicationLimitReached(applications, jobId) {
  return await applications.countBy({ job_id: jobId }) >= JOB_APPLICATION_LIMIT;
}

export async function getJobApplicationAvailability(jobId, userId) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const applications = source.getRepository('job_applications');
  const limitReached = await jobApplicationLimitReached(applications, jobId);
  if (userId === undefined) return { limitReached };
  const alreadyApplied = await applications.existsBy({ job_id: jobId, user_id: userId });
  return { limitReached, alreadyApplied };
}

export async function getSubmittedJobApplication(jobId, userId) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const application = await source.getRepository('job_applications').findOneBy({ job_id: jobId, user_id: userId });
  if (!application) return null;
  const { name, email, phone, experience, pteScore, notes, jobTitle, resumeIds } = parseJsonColumn(application.data_json, {});
  const resumeId = isJobUuid(resumeIds?.[0]) ? resumeIds[0] : null;
  return { name, email, phone, experience, pteScore, notes, jobTitle, resumeId, createdAt: application.created_at };
}

export async function saveJobApplication(jobId, user, application, countryCode) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const { resumeIds, ...details } = application;
  try {
    return await source.transaction(async (manager) => {
      const listing = await manager.getRepository('job_listings').findOne({ where: { id: jobId }, lock: { mode: 'pessimistic_write' } });
      if (!listing || jobStatus(listing) !== 'active') throw conflict('This job is no longer accepting applications.');
      const job = parseJsonColumn(listing.data_json, {});
      if (!isRemoteJob(job) && (!countryCode || getJobCountry(job) !== countryCode)) {
        throw Object.assign(new Error('This job accepts applications from its listed country only.'), { statusCode: 403 });
      }
      const applications = manager.getRepository('job_applications');
      if (await applications.existsBy({ job_id: jobId, user_id: user.id })) return false;
      // The listing lock serializes submissions and restorations before checking capacity.
      if (await jobApplicationLimitReached(applications, jobId)) {
        throw Object.assign(conflict('This job has reached its application limit.'), { code: JOB_APPLICATION_LIMIT_CODE });
      }
      const resumes = manager.getRepository('job_resumes');
      await applications.insert({
        job_id: jobId,
        user_id: user.id,
        data_json: serializeJsonParam({
          ...details, accountName: user.name, email: user.email, countryCode, resumeIds,
          jobTitle: job.title, jobCompany: job.company, jobPublishedAt: listing.created_at,
        }),
      });
      const validSince = new Date(Date.now() - STAGED_RESUME_TTL);
      const staged = await resumes.findOne({
        where: { id: resumeIds[0], job_id: jobId, user_id: user.id, state: 'staged', created_at: MoreThan(validSince) },
        lock: { mode: 'pessimistic_write' },
      });
      if (!staged) throw Object.assign(new Error('The CV upload is unavailable. Select the file and upload it again.'), { statusCode: 400 });
      const extension = getJobResumeExtension(staged.mime_type, extname(staged.filename || ''));
      const filename = resumeFilename(details.name, user.email, job.title, staged.id, extension);
      await resumes.update({ id: staged.id }, { state: 'queued', filename });
      await manager.getRepository('job_application_updates').insert({
        job_id: jobId,
        user_id: user.id,
        updated_by: user.id,
        job_title: job.title,
        stage: 'applied',
        comment: 'Your application was submitted successfully.',
      });
      return true;
    });
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    return false;
  }
}

export async function listJobApplications(jobId, page) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const store = source.getRepository('job_applications');
  const pageSize = 20;
  const [rows, total] = await store.findAndCount({
    where: { job_id: jobId }, order: { created_at: 'DESC', user_id: 'DESC' }, skip: (page - 1) * pageSize, take: pageSize,
  });
  return {
    items: rows.map((row) => ({ ...parseJsonColumn(row.data_json), userId: row.user_id, createdAt: row.created_at })),
    page, pageSize, total, totalPages: Math.ceil(total / pageSize),
  };
}
