import { randomUUID } from 'node:crypto';
import { loadAccountNumbers } from '../auth/accountNumbers.model.js';
import { lstat, mkdir, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { In, IsNull, LessThan, Not } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { getJobResumeExtension, isJobUuid, JOB_RESUME_DIRECTORY, JOB_RESUME_FORMATS, JOB_RESUME_LIMIT, JOB_RESUME_MAX_MB } from '../../shared/jobListings.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { MEDIA_STORAGE_ROOT } from '../media/voiceStorage.service.js';
import { ensureJobTables, expireJobListings, jobStatus, STAGED_RESUME_TTL } from './jobs.model.js';

const jobsRoot = path.join(MEDIA_STORAGE_ROOT, JOB_RESUME_DIRECTORY);
const incomingRoot = path.join(jobsRoot, '.incoming');
const incomingPath = (id) => path.join(incomingRoot, id);
let worker;
let running = false;

function resumeType(bytes) {
  const header = bytes.subarray(0, 12);
  if (header.toString('ascii', 0, 5) === '%PDF-' && bytes.subarray(-4096).includes('%%EOF')) return 'application/pdf';
  if (header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (header.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return 'image/jpeg';
  if (header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (/^GIF8[79]a$/.test(header.toString('ascii', 0, 6))) return 'image/gif';
  if (header.toString('ascii', 4, 8) === 'ftyp' && /^(avif|avis)$/.test(header.toString('ascii', 8, 12))) return 'image/avif';
  if (bytes.length >= 26 && header.toString('ascii', 0, 2) === 'BM') return 'image/bmp';
  return null;
}

function ensureResumeStorage() {
  return mkdir(incomingRoot, { recursive: true, mode: 0o700 });
}

export async function stageResume(jobId, userId, countryCode, bytes, requestedExtension) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > JOB_RESUME_LIMIT) {
    throw Object.assign(new Error(`Choose a CV file up to ${JOB_RESUME_MAX_MB} MB.`), { statusCode: 400 });
  }
  const mimeType = resumeType(bytes);
  if (!mimeType) throw Object.assign(new Error(`Choose a valid ${JOB_RESUME_FORMATS} CV.`), { statusCode: 415 });
  const extension = getJobResumeExtension(mimeType, requestedExtension);
  if (requestedExtension !== undefined && extension !== requestedExtension) {
    throw Object.assign(new Error('The CV file extension must match its format.'), { statusCode: 415 });
  }
  await ensureJobTables();
  const source = await getDataSource('cms');
  const resumes = source.getRepository('job_resumes');
  const id = randomUUID();
  await ensureResumeStorage();
  await resumes.insert({
    id, job_id: jobId, user_id: userId, country_code: countryCode,
    mime_type: mimeType, byte_size: bytes.length, state: 'staged', filename: 'resume' + extension,
  });
  try {
    await writeFile(incomingPath(id), bytes, { flag: 'wx', mode: 0o600, flush: true });
  } catch (error) {
    await rm(incomingPath(id), { force: true }).then(() => resumes.delete({ id, state: 'staged' })).catch(() => {});
    throw error;
  }
  return { id, mimeType };
}

async function lockResume(source, id, action) {
  return source.transaction(async (manager) => {
    const resumes = manager.getRepository('job_resumes');
    const file = await resumes.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!file) return false;
    return action(resumes, file);
  });
}

async function removeStagedFile(source, id, allowed) {
  return lockResume(source, id, async (resumes, file) => {
    if (file.state !== 'staged' || !allowed(file)) return false;
    await rm(incomingPath(id), { force: true });
    await resumes.delete({ id });
    return true;
  });
}

export async function discardStagedResume(jobId, userId, id) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  return removeStagedFile(source, id, (file) => file.job_id === jobId && file.user_id === userId);
}

async function removeLegacyResumeDirectory(id) {
  await rmdir(path.join(jobsRoot, id)).catch((error) => {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error;
  });
}

async function processStoredResume(source, id) {
  await lockResume(source, id, async (resumes, file) => {
    if (!file.purge_requested_at && file.state !== 'queued' && !(file.state === 'ready' && !file.flat_storage)) return;
    const { filename, flatPath, legacyPaths } = resumePaths(file);
    if (file.purge_requested_at) {
      for (const candidate of [incomingPath(id), flatPath, ...legacyPaths]) await rm(candidate, { force: true });
      await removeLegacyResumeDirectory(id);
      await resumes.delete({ id });
      return;
    }
    const candidates = file.state === 'queued' ? [incomingPath(id), ...legacyPaths] : legacyPaths;
    const targetExists = await isStoredFile(flatPath, file.byte_size);
    let sourcePath;
    for (const candidate of candidates) {
      if (await isStoredFile(candidate, file.byte_size)) {
        sourcePath = candidate;
        break;
      }
    }
    if (sourcePath) {
      if (targetExists) throw new Error('A CV already exists at the storage destination.');
      await rename(sourcePath, flatPath);
    } else if (!targetExists) {
      throw new Error('CV file is missing from storage.');
    }
    // A completed rename can survive a restart before the database update.
    await removeLegacyResumeDirectory(id);
    await resumes.update({ id }, { state: 'ready', filename, flat_storage: true, last_attempt_at: new Date() });
  });
}

export async function purgeProfileResumes(userId, limit) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const resumes = source.getRepository('job_resumes');
  const rows = await resumes.find({ where: { user_id: userId }, select: { id: true }, order: { id: 'ASC' }, take: limit });
  for (const { id } of rows) {
    await resumes.update({ id, user_id: userId }, { purge_requested_at: new Date() });
    await processStoredResume(source, id);
  }
  return rows.length === limit;
}

function resumeStorageFilename(file) {
  if (!file.filename?.endsWith('.job')) return file.filename;
  return file.filename.slice(0, -4) + getJobResumeExtension(file.mime_type);
}

function resumePaths(file) {
  const filename = resumeStorageFilename(file);
  if (!isJobUuid(file.id) || !filename || !file.filename || /[/\\]/.test(file.filename)) {
    throw new Error('Invalid CV storage location.');
  }
  const extension = path.extname(filename);
  const basename = path.basename(filename, extension);
  const idSuffix = '-' + file.id;
  const storageName = basename.endsWith(idSuffix) ? filename : basename + idSuffix + extension;
  const legacyNames = [...new Set([file.filename, filename])];
  return {
    filename,
    storageName,
    flatPath: path.join(jobsRoot, storageName),
    legacyPaths: legacyNames.map((name) => path.join(jobsRoot, file.id, name)),
  };
}

function resumeFile(file) {
  const { filename, flatPath, legacyPaths } = resumePaths(file);
  const paths = file.flat_storage ? [flatPath] : [...legacyPaths, flatPath];
  if (file.state === 'queued') paths.unshift(incomingPath(file.id));
  return { filename, mime_type: file.mime_type, paths };
}

async function isStoredFile(filename, expectedBytes) {
  try {
    const details = await lstat(filename);
    if (!details.isFile() || details.size !== expectedBytes) throw new Error('Stored CV size or type does not match.');
    return true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return false;
  }
}

export async function describeApplicationResume(resume, expectedId) {
  if (!resume?.id) return { status: expectedId ? 'missing' : 'none' };
  const details = { id: resume.id, name: resume.filename, mimeType: resume.mime_type };
  if (resume.state !== 'ready') return { ...details, status: 'pending' };
  try {
    for (const filename of resumeFile(resume).paths) {
      if (await isStoredFile(filename, Number(resume.byte_size))) return { ...details, status: 'available' };
    }
    return { ...details, status: 'missing' };
  } catch {
    return { ...details, status: 'unavailable' };
  }
}

export async function processJobResumes() {
  if (running) return;
  running = true;
  try {
    await expireJobListings();
    await ensureResumeStorage();
    const source = await getDataSource('cms');
    const resumes = source.getRepository('job_resumes');
    const pending = await resumes.find({
      where: [{ state: 'queued' }, { state: 'ready', flat_storage: false }, { purge_requested_at: Not(IsNull()) }],
      order: { last_attempt_at: 'ASC', created_at: 'ASC' }, take: 30, select: { id: true },
    });
    for (const { id } of pending) {
      try {
        await processStoredResume(source, id);
      } catch (error) {
        await resumes.update({ id }, { last_attempt_at: new Date() }).catch(() => {});
        console.error('[Job resumes] Could not finish processing a CV.', error.code || error.message);
      }
    }
    const cutoff = new Date(Date.now() - STAGED_RESUME_TTL);
    const expired = await resumes.find({ where: { state: 'staged', created_at: LessThan(cutoff) }, take: 30, select: { id: true } });
    for (const { id } of expired) {
      await removeStagedFile(source, id, (file) => file.created_at < cutoff).catch((error) => {
        console.error('[Job resumes] Could not clear an expired draft.', error.code || 'Storage error');
      });
    }
  } catch (error) {
    console.error('[Job resumes] Resume processing will retry.', error.code || 'Service unavailable');
  } finally {
    running = false;
  }
}

export function startJobResumeWorker() {
  worker ??= setInterval(() => void processJobResumes(), 30_000).unref();
  void processJobResumes();
}

export function stopJobResumeWorker() {
  if (worker) clearInterval(worker);
  worker = undefined;
}

function resumeApplicationMatch(alias) {
  return `${alias}.job_id = resume.job_id AND ${alias}.user_id = resume.user_id
    AND JSON_CONTAINS(${alias}.data_json, JSON_QUOTE(resume.id), '$.resumeIds') = 1`;
}

function submittedResumes(source) {
  return source.getRepository('job_resumes').createQueryBuilder('resume')
    .innerJoin('job_applications', 'application', resumeApplicationMatch('application'))
    .where('resume.purge_requested_at IS NULL');
}

async function findResumeLocation(row) {
  try {
    const file = resumeFile({
      id: row.id, filename: row.filename, mime_type: row.mimeType, state: row.state, flat_storage: Number(row.flatStorage),
    });
    for (const candidate of file.paths) {
      if (await isStoredFile(candidate, Number(row.byteSize))) {
        return { status: 'available', relativePath: path.relative(MEDIA_STORAGE_ROOT, candidate).split(path.sep).join('/') };
      }
    }
    return { status: 'missing', relativePath: null };
  } catch {
    return { status: 'unavailable', relativePath: null };
  }
}

export async function listStoredResumes({ page, pageSize, search, sort }) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const query = source.getRepository('job_resumes').createQueryBuilder('resume')
    .leftJoin('job_application_recycle_bin', 'archived', resumeApplicationMatch('archived'))
    .leftJoin('job_applications', 'application', resumeApplicationMatch('application'))
    .leftJoin('job_listings', 'listing', 'listing.id = resume.job_id')
    .where('resume.purge_requested_at IS NULL')
    .andWhere("resume.state IN ('queued', 'ready')")
    .andWhere('(application.job_id IS NOT NULL OR archived.id IS NOT NULL)');
  if (search) query.andWhere('LOCATE(:search, resume.filename) > 0', { search });
  const total = await query.getCount();
  const totalPages = Math.ceil(total / pageSize);
  const currentPage = Math.min(page, Math.max(1, totalPages));
  const dateColumn = 'resume.created_at';
  const [column, direction] = ({
    oldest: [dateColumn, 'ASC'], name: ['resume.filename', 'ASC'], largest: ['resume.byte_size', 'DESC'],
    smallest: ['resume.byte_size', 'ASC'], reverseName: ['resume.filename', 'DESC'],
  })[sort] || [dateColumn, 'DESC'];
  query.select([
    'resume.id AS id', 'resume.filename AS filename', 'resume.flat_storage AS flatStorage', 'resume.mime_type AS mimeType', 'resume.byte_size AS byteSize',
    'resume.job_id AS jobId', 'resume.user_id AS userId', 'resume.country_code AS countryCode',
    'resume.created_at AS createdAt', 'resume.state AS state', 'archived.id AS recycleId', 'archived.trashed_at AS trashedAt',
    'listing.data_json AS listing',
    'listing.created_at AS listingPublishedAt', 'listing.status AS listingStatus',
  ]).addSelect('COALESCE(archived.data_json, application.data_json)', 'details');
  const rows = await query.orderBy(column, direction).addOrderBy('resume.id', 'ASC')
    .offset((currentPage - 1) * pageSize).limit(pageSize).getRawMany();
  const numbers = await loadAccountNumbers(rows.map(({ userId }) => userId));
  const now = Date.now();
  return {
    items: await Promise.all(rows.map(async ({ details, listing, listingPublishedAt, listingStatus, flatStorage, state, ...row }) => {
      const { name, accountName, email, jobTitle, jobCompany, jobPublishedAt, resumeIds } = parseJsonColumn(details) ?? {};
      const job = parseJsonColumn(listing);
      const storage = await findResumeLocation({ ...row, flatStorage, state });
      return {
        ...row, name, accountName, email, ...storage, accountNumber: numbers.get(Number(row.userId)) ?? null,
        submissionId: resumeIds?.[0],
        jobTitle: jobTitle || job?.title || null,
        jobCompany: jobCompany || job?.company || null,
        jobPublishedAt: jobPublishedAt || listingPublishedAt || null,
        jobStatus: listingStatus ? jobStatus({ status: listingStatus, created_at: listingPublishedAt }, now) : 'deleted',
      };
    })), page: currentPage, pageSize, total, totalPages,
  };
}

export async function getStoredResume(id, owner) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const query = submittedResumes(source)
    .andWhere('resume.id = :id', { id })
    .andWhere("resume.state IN ('queued', 'ready')");
  if (owner) query.andWhere('resume.job_id = :jobId AND resume.user_id = :userId', owner);
  const file = await query.getOne();
  return file ? resumeFile(file) : null;
}

export async function getRecycledResume(recycleId, requestedId) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const record = await source.getRepository('job_application_recycle_bin').findOneBy({ id: recycleId });
  if (!record) return null;
  const resumeIds = parseJsonColumn(record.data_json)?.resumeIds;
  if (!Array.isArray(resumeIds)) return null;
  const id = requestedId === undefined ? resumeIds[0] : requestedId;
  if (!isJobUuid(id) || !resumeIds.includes(id)) return null;
  const file = await source.getRepository('job_resumes').findOneBy({
    id, job_id: record.job_id, user_id: record.user_id, state: In(['queued', 'ready']), purge_requested_at: IsNull(),
  });
  return file ? resumeFile(file) : null;
}
