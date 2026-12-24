import { extname } from 'node:path';
import { MoreThan } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { getJobCountry, getJobResumeExtension, isJobUuid, isRemoteJob } from '../../shared/jobListings.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { PTE_JOB_LISTINGS } from '../../shared/publicJobListings.js';

let jobTablesReady;
export const STAGED_RESUME_TTL = 24 * 60 * 60 * 1000;

export function ensureJobTables() {
  jobTablesReady ??= ensureTables('cms', ['job_listings', 'job_applications', 'job_resumes']).catch((error) => {
    jobTablesReady = undefined;
    throw error;
  });
  return jobTablesReady;
}

function publicListing(row) {
  const postedDaysAgo = Math.max(0, Math.floor((Date.now() - new Date(row.created_at).getTime()) / 86_400_000));
  const job = parseJsonColumn(row.data_json, {});
  return { ...job, countryCode: getJobCountry(job), id: row.id, postedDaysAgo };
}

export async function listJobListings() {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const rows = await source.getRepository('job_listings').find({ order: { created_at: 'DESC', id: 'DESC' } });
  return rows.map(publicListing);
}

export async function createJobListing(id, job) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const listings = source.getRepository('job_listings');
  const data = serializeJsonParam(job);
  try {
    await listings.insert({ id, data_json: data });
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
  }
  const saved = await listings.findOneByOrFail({ id });
  if (saved.data_json === data) return publicListing(saved);
  const previous = parseJsonColumn(saved.data_json, {});
  const inheritedCountry = getJobCountry(previous);
  return !previous.countryCode && inheritedCountry && serializeJsonParam({ ...previous, countryCode: inheritedCountry }) === data
    ? publicListing(saved) : null;
}

export async function getJob(id) {
  const builtIn = PTE_JOB_LISTINGS.find((job) => String(job.id) === id);
  if (builtIn) return { ...builtIn, countryCode: getJobCountry(builtIn) };
  if (!isJobUuid(id)) return null;
  await ensureJobTables();
  const source = await getDataSource('cms');
  const listing = await source.getRepository('job_listings').findOneBy({ id });
  return listing ? publicListing(listing) : null;
}

export async function setJobCountry(id, countryCode) {
  if (!isJobUuid(id)) return null;
  await ensureJobTables();
  const source = await getDataSource('cms');
  return source.transaction(async (manager) => {
    const listings = manager.getRepository('job_listings');
    const row = await listings.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!row) return null;
    const job = parseJsonColumn(row.data_json, {});
    if (isRemoteJob(job)) return publicListing(row);
    row.data_json = serializeJsonParam({ ...job, countryCode });
    await listings.update({ id }, { data_json: row.data_json });
    return publicListing(row);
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

export async function hasJobApplication(jobId, userId) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  return source.getRepository('job_applications').existsBy({ job_id: jobId, user_id: userId });
}

export async function saveJobApplication(jobId, user, application, countryCode, jobTitle) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const { resumeIds, ...details } = application;
  try {
    await source.transaction(async (manager) => {
      const applications = manager.getRepository('job_applications');
      const resumes = manager.getRepository('job_resumes');
      await applications.insert({
        job_id: jobId,
        user_id: user.id,
        data_json: serializeJsonParam({ ...details, accountName: user.name, email: user.email, countryCode, resumeIds }),
      });
      const validSince = new Date(Date.now() - STAGED_RESUME_TTL);
      const staged = await resumes.findOne({
        where: { id: resumeIds[0], job_id: jobId, user_id: user.id, state: 'staged', created_at: MoreThan(validSince) },
        lock: { mode: 'pessimistic_write' },
      });
      if (!staged) throw Object.assign(new Error('The CV upload is unavailable. Select the file and upload it again.'), { statusCode: 400 });
      const extension = getJobResumeExtension(staged.mime_type, extname(staged.filename || ''));
      const filename = resumeFilename(details.name, user.email, jobTitle, staged.id, extension);
      await resumes.update({ id: staged.id }, { state: 'queued', filename });
    });
    return true;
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
