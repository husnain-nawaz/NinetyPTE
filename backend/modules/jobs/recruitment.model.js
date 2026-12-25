import { randomUUID } from 'node:crypto';
import { In, IsNull } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { canChangeJobRecruitmentStage, isJobUuid, JOB_APPLICATION_BIN, JOB_APPLICATION_LIMIT, JOB_RECRUITMENT_STAGES } from '../../shared/jobListings.js';
import { loadJobActorNames } from './jobHistory.js';
import { notifyApplicantOfApplicationChange } from './jobNotices.js';
import { describeApplicationResume } from './jobResumes.js';
import { ensureJobTables, getJob, jobApplicationLimitReached, jobStatus } from './jobs.model.js';

const RECYCLE_BIN = 'job_application_recycle_bin';

async function recruitmentDataSource() {
  await ensureJobTables();
  return getDataSource('cms');
}

function jobApplicationQuery(source, recycled) {
  const query = source.getRepository(recycled ? RECYCLE_BIN : 'job_applications').createQueryBuilder('application')
    .leftJoin('job_listings', 'listing', 'listing.id = application.job_id');
  if (recycled) query.where('application.bin_source = :binSource', { binSource: JOB_APPLICATION_BIN.appliedUsers });
  return query;
}

function applicationsQuery(source, recycled) {
  const query = jobApplicationQuery(source, recycled)
    .leftJoin('job_resumes', 'resume', `resume.id = JSON_UNQUOTE(JSON_EXTRACT(application.data_json, '$.resumeIds[0]'))
      AND resume.job_id = application.job_id AND resume.user_id = application.user_id AND resume.purge_requested_at IS NULL`)
    .select([
      'application.job_id AS jobId', 'application.user_id AS userId', 'application.data_json AS details',
      'application.stage AS stage', 'application.revision AS revision', 'application.created_at AS createdAt',
      'listing.data_json AS listing', 'listing.status AS listingStatus', 'listing.created_at AS listingCreatedAt',
      'resume.id AS resumeId', 'resume.filename AS resumeName', 'resume.mime_type AS resumeType',
      'resume.state AS resumeState', 'resume.flat_storage AS resumeFlatStorage', 'resume.byte_size AS resumeBytes',
    ]);
  if (recycled) query.addSelect(['application.id AS recycleId', 'application.trashed_at AS trashedAt']);
  return query;
}

async function applicationSummary(row, details = parseJsonColumn(row.details) ?? {}) {
  const listing = parseJsonColumn(row.listing) ?? {};
  const resume = await describeApplicationResume({
    id: row.resumeId, filename: row.resumeName, mime_type: row.resumeType,
    state: row.resumeState, flat_storage: Number(row.resumeFlatStorage), byte_size: row.resumeBytes,
  }, details.resumeIds?.[0]);
  return {
    jobId: row.jobId, userId: Number(row.userId), name: details.name, email: details.email,
    jobTitle: listing.title || details.jobTitle || 'Deleted job',
    jobCompany: listing.company || details.jobCompany || null,
    jobStatus: row.listingStatus ? jobStatus({ status: row.listingStatus, created_at: row.listingCreatedAt }) : 'deleted',
    stage: row.stage, revision: Number(row.revision), createdAt: row.createdAt,
    resume,
    ...(row.recycleId && { recycleId: row.recycleId, trashedAt: row.trashedAt }),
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

export async function listRecruitmentJobs({ search, page, recycled }) {
  const source = await recruitmentDataSource();
  const title = "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(listing.data_json, '$.title')), JSON_UNQUOTE(JSON_EXTRACT(application.data_json, '$.jobTitle')), 'Deleted job')";
  const company = "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(listing.data_json, '$.company')), JSON_UNQUOTE(JSON_EXTRACT(application.data_json, '$.jobCompany')), '')";
  const pageSize = 20;
  const query = jobApplicationQuery(source, recycled)
    .select(['application.job_id AS id', `MAX(${title}) AS title`, `MAX(${company}) AS company`])
    .groupBy('application.job_id');
  if (search) query.andWhere(`LOCATE(:search, LOWER(CONCAT_WS(' ', ${title}, ${company}, application.job_id))) > 0`, { search: search.toLowerCase() });
  const rows = await query.orderBy('title', 'ASC').addOrderBy('application.job_id', 'ASC')
    .offset((page - 1) * pageSize).limit(pageSize + 1).getRawMany();
  return { items: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

export async function listRecruitmentApplications({ jobId, stage, search, from, before, page, pageSize, recycled }) {
  const source = await recruitmentDataSource();
  const query = applicationsQuery(source, recycled);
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
  if (recycled) query.orderBy('application.trashed_at', 'DESC').addOrderBy('application.id', 'ASC');
  else query.orderBy('application.created_at', 'DESC').addOrderBy('application.job_id', 'ASC').addOrderBy('application.user_id', 'ASC');
  const rows = await query.offset((currentPage - 1) * pageSize).limit(pageSize).getRawMany();
  const items = await Promise.all(rows.map((row) => applicationSummary(row)));
  let job;
  if (jobId) {
    const selected = items[0];
    if (selected) job = { id: jobId, title: selected.jobTitle, company: selected.jobCompany };
    else {
      const listing = await getJob(jobId, { includeHidden: true });
      if (listing) job = { id: jobId, title: listing.title, company: listing.company };
    }
  }
  return { items, job, page: currentPage, pageSize, total, totalPages };
}

async function recruitmentApplicationDetails(source, row) {
  if (!row) return null;
  const details = parseJsonColumn(row.details) ?? {};
  const [summary, updates] = await Promise.all([
    applicationSummary(row, details),
    source.getRepository('job_application_updates').find({
      where: { job_id: row.jobId, user_id: Number(row.userId), recycled_application_id: row.recycleId || IsNull(), notice_title: IsNull() },
      order: { id: 'DESC' }, take: 10,
      select: { id: true, stage: true, comment: true, updated_by: true, created_at: true },
    }),
  ]);
  const actorNames = await loadJobActorNames(updates.map(({ updated_by }) => updated_by));

  return {
    ...summary,
    submissionId: applicationSubmissionId(details, row.createdAt),
    accountName: details.accountName, phone: details.phone, countryCode: details.countryCode,
    experience: details.experience, pteScore: details.pteScore, notes: details.notes,
    updates: updates.map(({ created_at, updated_by, ...update }) => ({
      ...update, createdAt: created_at, actorId: updated_by, actorName: actorNames.get(Number(updated_by)) || null,
    })),
  };
}

export async function getRecruitmentApplication(jobId, userId) {
  const source = await recruitmentDataSource();
  const row = await applicationsQuery(source, false)
    .where('application.job_id = :jobId AND application.user_id = :userId', { jobId, userId }).getRawOne();
  return recruitmentApplicationDetails(source, row);
}

export async function getRecycledApplication(recycleId) {
  const source = await recruitmentDataSource();
  const row = await applicationsQuery(source, true).andWhere('application.id = :recycleId', { recycleId }).getRawOne();
  return recruitmentApplicationDetails(source, row);
}

export async function updateRecruitmentStage({ jobId, userId, editorId, editorName, stage, comment, revision, submissionId }) {
  const source = await recruitmentDataSource();
  return source.transaction(async (manager) => {
    const where = { job_id: jobId, user_id: userId };
    const applications = manager.getRepository('job_applications');
    const application = await lockApplication(applications, where, revision, submissionId);
    if (!application) return null;
    if (!canChangeJobRecruitmentStage(application.stage, stage)) {
      throw Object.assign(new Error('Choose a later recruitment stage. Hired and Rejected are final.'), { statusCode: 409 });
    }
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
    return { stage, revision: revision + 1, update: { id: recorded.identifiers[0].id, stage, comment, createdAt, actorId: editorId, actorName: editorName } };
  });
}

async function moveApplicationToRecycleBin(manager, application, notification, binSource) {
  const { job_id, user_id } = application;
  const id = randomUUID();
  await manager.getRepository(RECYCLE_BIN).insert({ ...application, id, bin_source: binSource, trashed_at: new Date() });
  await manager.getRepository('job_application_updates').update(
    { job_id, user_id, recycled_application_id: IsNull(), notice_title: IsNull() }, { recycled_application_id: id },
  );
  await manager.getRepository('job_applications').delete({ job_id, user_id });
  await notifyApplicantOfApplicationChange(manager, application, 'trash', notification);
}

export async function trashRecruitmentApplication({ jobId, userId, revision, submissionId, editorId, reason }) {
  const source = await recruitmentDataSource();
  return source.transaction(async (manager) => {
    const where = { job_id: jobId, user_id: userId };
    const applications = manager.getRepository('job_applications');
    const application = await lockApplication(applications, where, revision, submissionId);
    if (!application) return false;
    const listing = await manager.getRepository('job_listings').findOneBy({ id: jobId });
    await moveApplicationToRecycleBin(manager, application, { editorId, reason, listing }, JOB_APPLICATION_BIN.appliedUsers);
    return true;
  });
}

export async function trashApplicationForDeletedJob(resumeId, notification) {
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

    await moveApplicationToRecycleBin(manager, application, notification, JOB_APPLICATION_BIN.fileManager);
    return true;
  });
}

export async function changeRecycledApplication(recycleId, binSource, { restore, editorId, reason }) {
  const source = await recruitmentDataSource();
  return source.transaction(async (manager) => {
    const bin = manager.getRepository(RECYCLE_BIN);
    const where = { id: recycleId, bin_source: binSource };
    const record = await bin.findOne({ where, lock: { mode: 'pessimistic_write' } });
    if (!record) return false;
    const { id: _id, bin_source: _binSource, trashed_at: _trashed, ...application } = record;
    const { job_id, user_id } = application;
    const updates = manager.getRepository('job_application_updates');
    const recycledUpdates = { job_id, user_id, recycled_application_id: recycleId };
    const listings = manager.getRepository('job_listings');
    const listing = restore ? await listings.findOne({ where: { id: job_id }, lock: { mode: 'pessimistic_write' } })
      : await listings.findOneBy({ id: job_id });
    if (restore) {
      const active = manager.getRepository('job_applications');
      if (await active.existsBy({ job_id, user_id })) {
        throw Object.assign(new Error('This applicant has reapplied. Move the current application to the Recycle Bin before restoring this one.'), { statusCode: 409 });
      }
      if (await jobApplicationLimitReached(active, job_id)) {
        throw Object.assign(new Error(`This job already has ${JOB_APPLICATION_LIMIT} applications. Free a place before restoring this one.`), { statusCode: 409 });
      }
      await active.insert({ ...application, revision: application.revision + 1 });
      await updates.update(recycledUpdates, { recycled_application_id: null });
    } else {
      const ids = parseJsonColumn(application.data_json)?.resumeIds;
      const resumeIds = Array.isArray(ids) ? ids.filter(isJobUuid) : [];
      if (resumeIds.length) await manager.getRepository('job_resumes').update(
        { id: In(resumeIds), job_id, user_id, purge_requested_at: IsNull() }, { purge_requested_at: new Date() },
      );
      await updates.delete(recycledUpdates);
    }
    await bin.delete(where);
    await notifyApplicantOfApplicationChange(manager, application, restore ? 'restore' : 'purge', { editorId, reason, listing });
    return true;
  });
}

export async function listRecruitmentNotifications(userId) {
  const source = await recruitmentDataSource();
  const rows = await source.getRepository('job_application_updates').find({
    where: { user_id: userId, dismissed: false, recycled_application_id: IsNull() }, order: { id: 'DESC' }, take: 50,
    select: { id: true, job_title: true, stage: true, notice_title: true, comment: true, is_read: true, created_at: true },
  });
  return rows.map((row) => {
    const stage = JOB_RECRUITMENT_STAGES[row.stage];
    return {
      id: row.id, title: `${row.notice_title || stage} · ${row.job_title}`,
      message: row.comment || `The recruitment team updated your application status to ${stage}.`,
      unread: !row.is_read, createdAt: row.created_at,
    };
  });
}

export async function updateRecruitmentNotifications(userId, action, id) {
  const source = await recruitmentDataSource();
  await source.getRepository('job_application_updates').update(
    { user_id: userId, dismissed: false, recycled_application_id: IsNull(), ...(id !== undefined && { id }) },
    action === 'dismiss' ? { dismissed: true } : { is_read: true },
  );
}
