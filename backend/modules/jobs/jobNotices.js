import { JOB_LISTING_LIFETIME_DAYS } from '../../shared/jobListings.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { JOB_REASON_SEPARATOR, recordJobHistory } from './jobHistory.js';

export const jobListingNotices = {
  publish: { title: 'Job published', message: 'The job was published on the public board.' },
  edit: { title: 'Job details updated' },
  country: { title: 'Job eligibility changed', message: 'The recruitment team updated the country eligible for this job. Review the posting for its latest location and application requirements.' },
  deactivate: { title: 'Job closed', message: 'The recruitment team made this listing inactive. Applications for it are closed.' },
  reactivate: { title: 'Job reopened', message: 'The recruitment team reactivated this listing. Eligible applicants can apply while places are available.' },
  trash: { title: 'Job moved to the Recycle Bin', message: 'The recruitment team moved this listing to the Recycle Bin. The job is closed to applications.' },
  restore: { title: 'Job listing restored', message: 'The recruitment team restored this listing from the Recycle Bin. The job is currently inactive.' },
  purge: { title: 'Job listing deleted', message: 'The recruitment team permanently removed this listing. Applications for it are closed.' },
  expired: { title: 'Job listing expired', message: `This listing reached the end of its ${JOB_LISTING_LIFETIME_DAYS}-day posting period. Applications are closed.` },
};

export const applicationNotices = {
  trash: {
    title: 'Application moved to the Recycle Bin',
    message: 'The recruitment team moved your application to the Recycle Bin. You can apply again if this job is open, you are eligible, and a place is available.',
  },
  restore: { title: 'Application restored', message: 'The recruitment team restored your application from the Recycle Bin. It is available for review again.' },
  purge: { title: 'Application permanently deleted', message: 'The recruitment team permanently removed your application, its CV files, and recruitment updates.' },
};

function applicantIds(manager, table, jobId) {
  return manager.getRepository(table).createQueryBuilder('application').select('application.user_id', 'userId')
    .distinct(true).where('application.job_id = :jobId', { jobId }).getRawMany();
}

async function saveJobNotices(manager, userIds, { jobId, jobTitle, title, message, editorId, reason, createdAt = new Date() }) {
  if (!userIds.length) return;
  const updates = manager.getRepository('job_application_updates');
  const common = {
    job_id: jobId,
    job_title: jobTitle || 'Job posting',
    updated_by: editorId ?? 0,
    stage: 'applied',
    notice_title: title,
    comment: reason ? message + JOB_REASON_SEPARATOR + reason : message,
    created_at: createdAt,
  };
  const batchSize = 200;
  for (let offset = 0; offset < userIds.length; offset += batchSize) {
    await updates.insert(userIds.slice(offset, offset + batchSize).map((user_id) => ({ ...common, user_id })));
  }
}

export async function recordJobListingChange(manager, listing, notice, notification = {}) {
  const createdAt = new Date();
  await recordJobHistory(manager, listing.id, notice, notification, createdAt);
  const [applications, recycled] = await Promise.all([
    applicantIds(manager, 'job_applications', listing.id),
    applicantIds(manager, 'job_application_recycle_bin', listing.id),
  ]);
  const userIds = [...new Set([...applications, ...recycled].map(({ userId }) => Number(userId)))];
  await saveJobNotices(manager, userIds, { ...notice, ...notification, jobId: listing.id, jobTitle: parseJsonColumn(listing.data_json)?.title, createdAt });
}

export async function notifyApplicantOfApplicationChange(manager, application, action, { editorId, reason, listing } = {}) {
  const jobTitle = parseJsonColumn(listing?.data_json)?.title || parseJsonColumn(application.data_json)?.jobTitle;
  return saveJobNotices(manager, [application.user_id], {
    ...applicationNotices[action], jobId: application.job_id, jobTitle, editorId, reason,
  });
}
