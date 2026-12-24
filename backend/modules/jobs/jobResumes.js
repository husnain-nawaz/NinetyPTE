import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { LessThan, Like } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { getJobResumeExtension, JOB_RESUME_DIRECTORY, JOB_RESUME_FORMATS, JOB_RESUME_LIMIT, JOB_RESUME_MAX_MB } from '../../shared/jobListings.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { MEDIA_STORAGE_ROOT } from '../media/voiceStorage.service.js';
import { ensureJobTables, STAGED_RESUME_TTL } from './jobs.model.js';

const jobsRoot = path.join(MEDIA_STORAGE_ROOT, JOB_RESUME_DIRECTORY);
const incomingRoot = path.join(jobsRoot, '.incoming');
const incomingPath = (id) => path.join(incomingRoot, id);
const storedPath = (file) => path.join(jobsRoot, file.id, file.filename);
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

async function finalizeResume(source, id) {
  await lockResume(source, id, async (resumes, file) => {
    const filename = resumeStorageFilename(file);
    const hasLegacyName = filename !== file.filename;
    if (file.state !== 'queued' && !(file.state === 'ready' && hasLegacyName)) return;
    const target = storedPath({ ...file, filename });
    if (file.state === 'queued') await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    const moved = (file.state === 'queued' && await moveResume(incomingPath(id), target)) ||
      (hasLegacyName && await moveResume(storedPath(file), target));
    if (!moved) {
      const existing = await stat(target);
      if (!existing.isFile() || existing.size !== file.byte_size) throw new Error('Stored CV size does not match.');
    }
    await resumes.update({ id }, { state: 'ready', filename, last_attempt_at: new Date() });
  });
}

function resumeStorageFilename(file) {
  if (!file.filename?.endsWith('.job')) return file.filename;
  return file.filename.slice(0, -4) + getJobResumeExtension(file.mime_type);
}

async function moveResume(from, to) {
  try {
    await rename(from, to);
    return true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return false;
  }
}

export async function processJobResumes() {
  if (running) return;
  running = true;
  try {
    await ensureResumeStorage();
    await ensureJobTables();
    const source = await getDataSource('cms');
    const resumes = source.getRepository('job_resumes');
    const pending = await resumes.find({
      where: [{ state: 'queued' }, { state: 'ready', filename: Like('%.job') }],
      order: { last_attempt_at: 'ASC', created_at: 'ASC' }, take: 30, select: { id: true },
    });
    for (const { id } of pending) {
      try {
        await finalizeResume(source, id);
      } catch (error) {
        await resumes.update({ id }, { last_attempt_at: new Date() }).catch(() => {});
        console.error('[Job resumes] Could not finish saving a queued CV.', error.code || 'Storage error');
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

export async function listStoredResumes({ page, pageSize, search, sort }) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const query = source.getRepository('job_resumes').createQueryBuilder('resume')
    .innerJoin('job_applications', 'application', 'application.job_id = resume.job_id AND application.user_id = resume.user_id')
    .where('resume.state = :state', { state: 'ready' });
  if (search) query.andWhere('LOCATE(:search, resume.filename) > 0', { search });
  const total = await query.getCount();
  const [column, direction] = ({
    oldest: ['resume.created_at', 'ASC'], name: ['resume.filename', 'ASC'], largest: ['resume.byte_size', 'DESC'],
    smallest: ['resume.byte_size', 'ASC'], reverseName: ['resume.filename', 'DESC'],
  })[sort] || ['resume.created_at', 'DESC'];
  const rows = await query.select([
    'resume.id AS id', 'resume.filename AS filename', 'resume.mime_type AS mimeType', 'resume.byte_size AS byteSize',
    'resume.user_id AS userId', 'resume.country_code AS countryCode', 'resume.created_at AS createdAt', 'application.data_json AS application',
  ]).orderBy(column, direction).addOrderBy('resume.id', 'ASC').offset((page - 1) * pageSize).limit(pageSize).getRawMany();
  return {
    items: rows.map(({ application, ...row }) => {
      const { name, accountName, email } = parseJsonColumn(application, {});
      return { ...row, name, accountName, email };
    }), page, pageSize, total, totalPages: Math.ceil(total / pageSize),
  };
}

export async function getStoredResume(id) {
  await ensureJobTables();
  const source = await getDataSource('cms');
  const file = await source.getRepository('job_resumes').findOneBy({ id, state: 'ready' });
  if (!file) return null;
  const filename = resumeStorageFilename(file);
  return { ...file, filename, path: storedPath({ ...file, filename }),
    ...(filename !== file.filename && { legacyPath: storedPath(file) }) };
}
