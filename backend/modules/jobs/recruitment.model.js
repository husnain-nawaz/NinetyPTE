import { In, IsNull } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { JOB_RECRUITMENT_STAGES } from '../../shared/jobListings.js';
import { ensureJobTables } from './jobs.model.js';

async function recruitmentDataSource() {
  await ensureJobTables();
  return getDataSource('cms');
}

function applicationsQuery(source) {
  return source.getRepository('job_applications').createQueryBuilder('application')
    .leftJoin('job_listings', 'listing', 'listing.id = application.job_id')
    .select([
      'application.job_id AS jobId', 'application.user_id AS userId', 'application.data_json AS details',
      'application.stage AS stage', 'application.revision AS revision', 'application.created_at AS createdAt',
      'listing.data_json AS listing',
    ]);
}

function applicationSummary(row) {
  const details = parseJsonColumn(row.details, {});
  const listing = parseJsonColumn(row.listing, {});
  return {
    jobId: row.jobId, userId: Number(row.userId), name: details.name, email: details.email,
    jobTitle: listing.title || details.jobTitle || 'Deleted job',
    stage: row.stage, revision: Number(row.revision), createdAt: row.createdAt,
  };
}

function applicationSubmissionId(details, createdAt) {
  return details.resumeIds?.[0] || new Date(createdAt).toISOString();
}

async function lockApplication(applications, where, revision, submissionId) {
  const application = await applications.findOne({ where, lock: { mode: 'pessimistic_write' } });
  if (!application) return null;
  const details = parseJsonColumn(application.data_json) ?? {};
  if (application.revision !== revision || applicationSubmissionId(details, application.created_at) !== submissionId) {
    throw Object.assign(new Error('This application has changed. Review the latest application before making changes.'), { statusCode: 409 });
  }
  return application;
}

export async function listRecruitmentApplications({ jobId, stage, search, from, before, page, pageSize }) {
  const source = await recruitmentDataSource();
  const query = applicationsQuery(source);
  if (jobId) query.andWhere('application.job_id = :jobId', { jobId });
  if (stage) query.andWhere('application.stage = :stage', { stage });
  if (from) query.andWhere('application.created_at >= :from', { from });
  if (before) query.andWhere('application.created_at < :before', { before });
  if (search) query.andWhere(`(
    LOCATE(:search, LOWER(JSON_UNQUOTE(JSON_EXTRACT(application.data_json, '$.name')))) > 0 OR
    LOCATE(:search, LOWER(JSON_UNQUOTE(JSON_EXTRACT(application.data_json, '$.email')))) > 0
  )`, { search: search.toLowerCase() });

  const total = await query.getCount();
  const totalPages = Math.ceil(total / pageSize);
  const currentPage = Math.min(page, Math.max(1, totalPages));
  const rows = await query.orderBy('application.created_at', 'DESC')
    .addOrderBy('application.job_id', 'ASC').addOrderBy('application.user_id', 'ASC')
    .offset((currentPage - 1) * pageSize).limit(pageSize).getRawMany();
  return { items: rows.map(applicationSummary), page: currentPage, pageSize, total, totalPages };
}

export async function getRecruitmentApplication(jobId, userId) {
  const source = await recruitmentDataSource();
  const row = await applicationsQuery(source)
    .where('application.job_id = :jobId AND application.user_id = :userId', { jobId, userId }).getRawOne();
  if (!row) return null;

  const details = parseJsonColumn(row.details, {});
  const [resume, updates] = await Promise.all([
    source.getRepository('job_resumes').findOne({
      where: { id: details.resumeIds?.[0] || '', job_id: jobId, user_id: userId },
      select: { id: true, filename: true, mime_type: true, state: true },
    }),
    source.getRepository('job_application_updates').find({
      where: { job_id: jobId, user_id: userId }, order: { id: 'DESC' }, take: 10,
      select: { id: true, stage: true, comment: true, created_at: true },
    }),
  ]);

  return {
    ...applicationSummary(row),
    submissionId: applicationSubmissionId(details, row.createdAt),
    accountName: details.accountName, phone: details.phone, countryCode: details.countryCode,
    experience: details.experience, pteScore: details.pteScore, notes: details.notes,
    resume: resume && resume.state !== 'staged' ? { id: resume.id, name: resume.filename, mimeType: resume.mime_type, ready: resume.state === 'ready' } : null,
    updates: updates.map(({ created_at, ...update }) => ({ ...update, createdAt: created_at })),
  };
}

export async function updateRecruitmentStage({ jobId, userId, editorId, stage, comment, revision, submissionId }) {
  const source = await recruitmentDataSource();
  return source.transaction(async (manager) => {
    const where = { job_id: jobId, user_id: userId };
    const applications = manager.getRepository('job_applications');
    const application = await lockApplication(applications, where, revision, submissionId);
    if (!application) return null;
    if (application.stage === stage && !comment) {
      throw Object.assign(new Error('Choose a new status or enter a message for the applicant.'), { statusCode: 400 });
    }

    const listing = await manager.getRepository('job_listings').findOneBy({ id: jobId });
    const jobTitle = parseJsonColumn(listing?.data_json, {}).title || parseJsonColumn(application.data_json, {}).jobTitle || 'Deleted job';
    // The status and its student notification commit together in the CMS database.
    await applications.update(where, { stage, revision: revision + 1 });
    const createdAt = new Date();
    const recorded = await manager.getRepository('job_application_updates').insert({
      ...where, updated_by: editorId, job_title: jobTitle, stage, comment, created_at: createdAt,
    });
    return { stage, revision: revision + 1, update: { id: recorded.identifiers[0].id, stage, comment, createdAt } };
  });
}

async function removeApplicationData(manager, where) {
  await manager.getRepository('job_resumes').update(
    { ...where, state: In(['queued', 'ready']), purge_requested_at: IsNull() },
    { purge_requested_at: new Date() },
  );
  await manager.getRepository('job_application_updates').delete(where);
  await manager.getRepository('job_applications').delete(where);
}

export async function deleteRecruitmentApplication({ jobId, userId, revision, submissionId }) {
  const source = await recruitmentDataSource();
  return source.transaction(async (manager) => {
    const where = { job_id: jobId, user_id: userId };
    const applications = manager.getRepository('job_applications');
    if (!await lockApplication(applications, where, revision, submissionId)) return false;

    await removeApplicationData(manager, where);
    return true;
  });
}

export async function deleteApplicationForDeletedJob(resumeId) {
  const source = await recruitmentDataSource();
  return source.transaction(async (manager) => {
    const resume = await manager.getRepository('job_resumes').findOneBy({ id: resumeId, state: 'ready', purge_requested_at: IsNull() });
    if (!resume) return false;

    const listing = await manager.getRepository('job_listings').findOne({
      where: { id: resume.job_id }, lock: { mode: 'pessimistic_write' },
    });
    if (listing) throw Object.assign(new Error('The job must be permanently deleted to remove its application data here.'), { statusCode: 409 });

    const where = { job_id: resume.job_id, user_id: resume.user_id };
    const application = await manager.getRepository('job_applications').findOne({ where, lock: { mode: 'pessimistic_write' } });
    const resumeIds = parseJsonColumn(application?.data_json)?.resumeIds;
    if (!Array.isArray(resumeIds) || !resumeIds.includes(resumeId)) return false;

    await removeApplicationData(manager, where);
    return true;
  });
}

export async function listRecruitmentNotifications(userId) {
  const source = await recruitmentDataSource();
  const rows = await source.getRepository('job_application_updates').find({
    where: { user_id: userId, dismissed: false }, order: { id: 'DESC' }, take: 50,
    select: { id: true, job_title: true, stage: true, comment: true, is_read: true, created_at: true },
  });
  return rows.map((row) => ({
    id: row.id, title: `${JOB_RECRUITMENT_STAGES[row.stage]} · ${row.job_title}`,
    message: row.comment, unread: !row.is_read, createdAt: row.created_at,
  }));
}

export async function updateRecruitmentNotifications(userId, action, id) {
  const source = await recruitmentDataSource();
  await source.getRepository('job_application_updates').update(
    { user_id: userId, dismissed: false, ...(id !== undefined && { id }) },
    action === 'dismiss' ? { dismissed: true } : { is_read: true },
  );
}
